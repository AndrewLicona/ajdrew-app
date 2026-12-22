import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, Post, Put, Req,
  ServiceUnavailableException, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import axios from 'axios';
// Solo YouTube: 'googleapis' carga los tipos de todas las APIs y la compilación necesita más de 1 GB.
import * as google from 'googleapis/build/src/apis/youtube';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { readCredential, sealCredential } from '../modules/social-media/services/social-credentials';
import { PrismaService } from '../prisma/prisma.service';

type Actor = { user: { id: string } };
type Upload = { actor: string; channel: string; url: string; size: number; until: number };
const CHUNK_LIMIT = 2 * 1024 * 1024;

@Controller('content-studio/desktop/youtube')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DesktopYoutubeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('channels')
  @Roles('ADMIN', 'EDITOR')
  channels() {
    return this.prisma.youtubeAccount.findMany({
      where: { isActive: true },
      select: { id: true, name: true, needsReconnect: true },
      orderBy: { name: 'asc' },
    });
  }

  @Post('uploads')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'EDITOR')
  async start(@Req() request: Actor, @Body() body: Record<string, unknown>) {
    const { accountId, title, description, size, madeForKids } = body;
    if (typeof accountId !== 'string' || typeof title !== 'string' || !title.trim()
      || Array.from(title).length > 100 || typeof description !== 'string'
      || Buffer.byteLength(description) > 5000 || typeof size !== 'number'
      || !Number.isSafeInteger(size) || size < 1 || size > 256 * 1024 ** 3
      || typeof madeForKids !== 'boolean') {
      throw new BadRequestException('Revisa el canal, el título, el tamaño del MP4 y la audiencia.');
    }
    const token = await this.channelToken(accountId);
    try {
      const response = await axios.post(
        'https://www.googleapis.com/upload/youtube/v3/videos',
        {
          snippet: { title, description, categoryId: '20' },
          status: { privacyStatus: 'private', selfDeclaredMadeForKids: madeForKids },
        },
        {
          params: { uploadType: 'resumable', part: 'snippet,status' },
          headers: { Authorization: `Bearer ${token}`, 'X-Upload-Content-Length': size, 'X-Upload-Content-Type': 'video/mp4' },
          timeout: 20_000,
          maxRedirects: 0,
        },
      );
      const url = this.googleUrl(response.headers.location);
      const upload: Upload = { actor: String(request.user.id), channel: accountId, url, size, until: Date.now() + 24 * 3600_000 };
      const data = Buffer.from(JSON.stringify(upload)).toString('base64url');
      return { ticket: `${data}.${this.signature(data).toString('base64url')}` };
    } catch {
      throw new ServiceUnavailableException('YouTube no abrió la sesión de carga. Revisa la conexión del canal en AJDREW.');
    }
  }

  @Put('uploads')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'EDITOR')
  @UseInterceptors(FileInterceptor('fragment', { limits: { fileSize: CHUNK_LIMIT, files: 1, fields: 2, fieldSize: 4096 } }))
  async fragment(
    @Req() request: Actor,
    @Body() body: Record<string, unknown>,
    @UploadedFile() fragment: { buffer: Buffer } | undefined,
  ) {
    const upload = this.readTicket(body.ticket, String(request.user.id));
    const range = body.range;
    const bytes = fragment?.buffer ?? Buffer.alloc(0);
    if (typeof range !== 'string') throw new BadRequestException('Rango del video inválido.');
    if (bytes.length === 0) {
      if (range !== `bytes */${upload.size}`) throw new BadRequestException('Rango del video inválido.');
    } else {
      const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
      const from = Number(match?.[1]);
      const to = Number(match?.[2]);
      if (!match || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
        Number(match[3]) !== upload.size || to + 1 - from !== bytes.length || to >= upload.size ||
        (to + 1 < upload.size && bytes.length % (256 * 1024) !== 0)) {
        throw new BadRequestException('Rango del video inválido.');
      }
    }

    const token = await this.channelToken(upload.channel);
    let response;
    try {
      response = await axios.put(this.googleUrl(upload.url), bytes, {
        headers: {
          Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4',
          'Content-Range': range, 'Content-Length': bytes.length,
        },
        timeout: 75_000,
        maxRedirects: 0,
        validateStatus: () => true,
      });
    } catch {
      throw new ServiceUnavailableException('La conexión con YouTube se interrumpió. Reanuda la misma sesión.');
    }
    if (response.status === 200 || response.status === 201) {
      const videoId = response.data?.id;
      if (typeof videoId === 'string') return { videoId };
    }
    if (response.status === 308) {
      const header = response.headers.range;
      if (!header) return { offset: 0 };
      const offset = Number(/^bytes=0-(\d+)$/.exec(header)?.[1]) + 1;
      if (Number.isSafeInteger(offset) && offset <= upload.size) return { offset };
    }
    if ([404, 410].includes(response.status)) {
      throw new ConflictException('La sesión de YouTube caducó. Comprueba el canal antes de iniciar otra.');
    }
    throw new ServiceUnavailableException(`YouTube no confirmó el fragmento (HTTP ${response.status}). Reanuda la misma sesión.`);
  }

  private async channelToken(accountId: string) {
    const channel = await this.prisma.youtubeAccount.findFirst({ where: { id: accountId, isActive: true } });
    if (!channel) throw new BadRequestException('El canal de YouTube ya no está activo.');
    const auth = new google.auth.OAuth2(
      process.env.YOUTUBE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID,
      process.env.YOUTUBE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET,
    );
    try {
      const accessToken = readCredential(channel.accessToken);
      auth.setCredentials({
        access_token: accessToken,
        refresh_token: readCredential(channel.refreshToken),
        // Sin fecha conocida se fuerza la renovación: google-auth-library trata 0 como "no vence".
        expiry_date: channel.expiryDate ? Number(channel.expiryDate) : 1,
      });
      const { token } = await auth.getAccessToken();
      if (!token) throw new Error('Sesión OAuth no disponible');
      if (token !== accessToken) {
        const renewed = auth.credentials.refresh_token;
        await this.prisma.youtubeAccount.updateMany({
          where: { id: channel.id, refreshToken: channel.refreshToken },
          data: {
            accessToken: sealCredential(token),
            refreshToken: renewed ? sealCredential(renewed) : undefined,
            expiryDate: auth.credentials.expiry_date ? BigInt(auth.credentials.expiry_date) : undefined,
          },
        });
      }
      return token;
    } catch (error) {
      const reason = (error as { response?: { data?: { error?: string } } }).response?.data?.error;
      if (reason === 'invalid_grant') {
        await this.prisma.youtubeAccount.updateMany({
          where: { id: channel.id, refreshToken: channel.refreshToken },
          data: { needsReconnect: true },
        });
      }
      throw new ServiceUnavailableException('Vuelve a conectar el canal de YouTube en AJDREW.');
    }
  }

  private googleUrl(input: string) {
    const url = new URL(input);
    if (url.protocol !== 'https:' || !['www.googleapis.com', 'youtube.googleapis.com'].includes(url.hostname)
      || url.pathname !== '/upload/youtube/v3/videos' || url.username || url.password || url.port
      || url.hash || !url.searchParams.get('upload_id')) {
      throw new BadRequestException('La sesión de YouTube no es válida.');
    }
    return url.href;
  }

  private signature(data: string) {
    const key = process.env.JWT_SECRET;
    if (!key) throw new Error('Falta la configuración de sesión.');
    return createHmac('sha256', key).update('ajdrew-studio-youtube:').update(data).digest();
  }

  private readTicket(ticket: unknown, actor: string): Upload {
    try {
      if (typeof ticket !== 'string' || ticket.length > 4096) throw new Error('Formato inválido');
      const [data, encodedSignature, ...extra] = ticket.split('.');
      if (!data || !encodedSignature || extra.length) throw new Error('Formato inválido');
      const given = Buffer.from(encodedSignature, 'base64url');
      const expected = this.signature(data);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new Error('Firma inválida');
      const upload = JSON.parse(Buffer.from(data, 'base64url').toString()) as Upload;
      if (upload.actor !== actor || upload.until <= Date.now()) throw new Error('Sesión caducada');
      return upload;
    } catch {
      throw new BadRequestException('La sesión de carga no es válida o caducó.');
    }
  }
}
