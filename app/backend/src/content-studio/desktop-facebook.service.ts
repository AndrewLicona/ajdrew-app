import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { createHash } from 'node:crypto';
import axios from 'axios';
import sharp from 'sharp';
import { Prisma } from '@prisma/client';
import { CloudinaryProvider } from '../media/cloudinary.provider';
import { readCredential } from '../modules/social-media/services/social-credentials';
import { metaGraphVersion } from '../modules/social-media/services/social-oauth.service';
import { PrismaService } from '../prisma/prisma.service';

const SOURCE = 'desktop-facebook';
const publicationFields = {
  id: true,
  referenciaId: true,
  estado: true,
  textoFinal: true,
  programadoPara: true,
  publicadoAt: true,
  errorMsg: true,
  createdAt: true,
} satisfies Prisma.SocialPublicationSelect;
const workFields = { ...publicationFields, referenciaTipo: true, imageUrl: true, metadata: true } satisfies Prisma.SocialPublicationSelect;
type Job = Prisma.SocialPublicationGetPayload<{ select: typeof workFields }>;

@Injectable()
export class DesktopFacebookService {
  private readonly logger = new Logger(DesktopFacebookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryProvider,
  ) {}

  pages() {
    return this.prisma.facebookAccount.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  publications() {
    return this.prisma.socialPublication.findMany({
      where: { referenciaTipo: SOURCE },
      select: publicationFields,
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
  }

  async accept(actor: string, png: Buffer, body: Record<string, unknown>) {
    const id = body.requestId;
    const accountId = body.pageId;
    const message = body.caption;
    const date = body.scheduledAt;
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new BadRequestException('El identificador de la solicitud no es válido.');
    }
    if (typeof accountId !== 'string' || !accountId || typeof message !== 'string' || message.length > 6000) {
      throw new BadRequestException('Revisa la página y el texto de la publicación.');
    }
    const scheduledAt = typeof date === 'string' ? new Date(date) : undefined;
    if (date !== undefined && (!scheduledAt || !Number.isFinite(scheduledAt.getTime()))) {
      throw new BadRequestException('La fecha programada no es válida.');
    }
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([actor, accountId, message, scheduledAt?.toISOString()]))
      .update(png).digest('hex');
    const prior = await this.prisma.socialPublication.findUnique({ where: { id }, select: workFields });
    if (prior) return this.replay(prior, fingerprint);
    if (scheduledAt && scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException('Selecciona una fecha futura.');
    }

    const account = await this.prisma.facebookAccount.findFirst({ where: { id: accountId, isActive: true }, select: { id: true } });
    if (!account) throw new BadRequestException('La página ya no está activa.');

    let image: Buffer;
    try {
      const input = sharp(png, { limitInputPixels: 8192 * 8192 });
      const metadata = await input.metadata();
      if (!['png', 'jpeg'].includes(metadata.format ?? '')) throw new Error('Formato desconocido');
      image = await input.rotate().resize(2160, 2160, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#121218' }).jpeg({ quality: 92 }).toBuffer();
    } catch {
      throw new BadRequestException('Selecciona una imagen PNG o JPG válida.');
    }

    let imageUrl: string;
    try {
      imageUrl = await this.cloudinary.uploadImage({ buffer: image }, SOURCE);
    } catch {
      throw new ServiceUnavailableException('No se pudo guardar la imagen. Puedes reenviar la misma solicitud.');
    }
    try {
      await this.prisma.socialPublication.create({
        data: {
          id,
          evento: 'desktop.facebook.publish',
          referenciaTipo: SOURCE,
          referenciaId: account.id,
          plataforma: 'facebook',
          estado: scheduledAt ? 'PROGRAMADO' : 'PENDIENTE',
          textoFinal: message,
          imageUrl,
          programadoPara: scheduledAt,
          metadata: { actor, fingerprint },
        },
        select: { id: true },
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      const existing = await this.prisma.socialPublication.findUniqueOrThrow({ where: { id }, select: workFields });
      return this.replay(existing, fingerprint);
    }

    if (!scheduledAt) await this.dispatch(id);
    return this.prisma.socialPublication.findUniqueOrThrow({ where: { id }, select: publicationFields });
  }

  async cancel(id: string) {
    const { count } = await this.prisma.socialPublication.updateMany({
      where: { id, referenciaTipo: SOURCE, estado: 'PROGRAMADO' },
      data: { estado: 'CANCELADO' },
    });
    if (count === 0) throw new ConflictException('Esta publicación ya no está programada.');
    return { id, estado: 'CANCELADO' };
  }

  private async replay(prior: Job, fingerprint: string) {
    const metadata = prior.metadata as { fingerprint?: string } | null;
    if (prior.referenciaTipo !== SOURCE || metadata?.fingerprint !== fingerprint) {
      throw new ConflictException('El identificador pertenece a otra solicitud.');
    }
    return this.prisma.socialPublication.findUniqueOrThrow({ where: { id: prior.id }, select: publicationFields });
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async publishDue() {
    // Tras un reinicio, una solicitud interrumpida después de contactar a Meta requiere revisión manual.
    await this.prisma.socialPublication.updateMany({
      where: { referenciaTipo: SOURCE, estado: 'PUBLICANDO', publicadoAt: { lt: new Date(Date.now() - 5 * 60_000) } },
      data: { estado: 'REVISAR', publicadoAt: null, errorMsg: 'Comprueba en Facebook si la publicación llegó antes de reenviarla.' },
    });
    const due = await this.prisma.socialPublication.findMany({
      where: {
        referenciaTipo: SOURCE,
        OR: [{ estado: 'PENDIENTE' }, { estado: 'PROGRAMADO', programadoPara: { lte: new Date() } }],
      },
      select: { id: true },
      orderBy: [{ programadoPara: 'asc' }, { createdAt: 'asc' }],
      take: 20,
    });
    for (const job of due) {
      try { await this.dispatch(job.id); }
      catch { this.logger.error('No se pudo procesar la publicación ' + job.id); }
    }
  }

  private async dispatch(id: string) {
    const claimed = await this.prisma.socialPublication.updateMany({
      where: {
        id,
        referenciaTipo: SOURCE,
        OR: [{ estado: 'PENDIENTE' }, { estado: 'PROGRAMADO', programadoPara: { lte: new Date() } }],
      },
      data: { estado: 'PUBLICANDO', publicadoAt: new Date(), intentos: { increment: 1 } },
    });
    if (claimed.count === 0) return;
    const job = await this.prisma.socialPublication.findUniqueOrThrow({ where: { id }, select: workFields });
    const account = await this.prisma.facebookAccount.findUnique({
      where: { id: job.referenciaId },
      select: { isActive: true, pageId: true, pageAccessToken: true },
    });
    if (!account?.isActive || !job.imageUrl) {
      await this.record(id, 'FALLIDO', 'La página ya no está activa o la imagen no está disponible.');
      return;
    }

    const version = metaGraphVersion();
    if (!/^v\d+\.\d+$/.test(version)) {
      await this.record(id, 'FALLIDO', 'La versión de Meta configurada no es válida.');
      return;
    }
    let pageToken: string;
    try {
      pageToken = readCredential(account.pageAccessToken);
    } catch {
      await this.record(id, 'FALLIDO', 'No se pudo leer la conexión de Facebook. Vuelve a conectar la página en AJDREW.');
      return;
    }
    let externalId: string;
    try {
      const response = await axios.post<{ id?: string; post_id?: string }>(
        `https://graph.facebook.com/${version}/${encodeURIComponent(account.pageId)}/photos`,
        { url: job.imageUrl, caption: job.textoFinal, published: true },
        { headers: { Authorization: `Bearer ${pageToken}` }, timeout: 25_000, maxRedirects: 0 },
      );
      externalId = response.data.post_id ?? response.data.id ?? '';
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      const rejected = status !== undefined && [400, 401, 403, 404, 429].includes(status);
      await this.record(id, rejected ? 'FALLIDO' : 'REVISAR', rejected
        ? 'Facebook rechazó la publicación. Revisa la página, los permisos y el estado de la cuenta.'
        : 'Facebook no confirmó el envío. Comprueba la página antes de volver a intentarlo.');
      return;
    }
    if (!externalId) {
      await this.record(id, 'REVISAR', 'Facebook respondió sin identificador. Comprueba la página antes de reenviar.');
      return;
    }
    await this.prisma.socialPublication.updateMany({
      where: { id, estado: 'PUBLICANDO' },
      data: {
        estado: 'PUBLICADO',
        publicadoAt: new Date(),
        metadata: { ...(job.metadata as Prisma.JsonObject), externalId },
      },
    });
  }

  private record(id: string, estado: string, errorMsg: string) {
    return this.prisma.socialPublication.updateMany({
      where: { id, estado: 'PUBLICANDO' },
      data: { estado, errorMsg, publicadoAt: null },
    });
  }
}

