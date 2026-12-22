import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../../auth/guards/roles.guard';
import { Roles } from '../../../auth/guards/roles.decorator';
import { DiscordService } from '../services/discord.service';
import { readCredential, sealCredential } from '../services/social-credentials';

// `satisfies` hace que TypeScript rechace columnas que no existen en la tabla.
const publicWebhook = { id: true, name: true, isActive: true, createdAt: true } satisfies Prisma.DiscordWebhookSelect;

export function discordWebhook(value: unknown) {
  const match = typeof value === 'string' && value.trim().match(
    /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d+)\/([\w-]+)\/?(?:\?.*)?$/,
  );
  if (!match) {
    throw new BadRequestException('Usa la URL del webhook de Discord. Empieza por https://discord.com/api/webhooks/');
  }
  return `https://discord.com/api/webhooks/${match[1]}/${match[2]}`;
}

@Controller('admin/discord')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminDiscordController {
  constructor(
    private prisma: PrismaService,
    private discordService: DiscordService,
  ) {}

  @Get('webhooks')
  async getWebhooks() {
    const webhooks = await this.prisma.discordWebhook.findMany({
      select: {
        ...publicWebhook,
        publications: {
          where: { publishedAt: { not: null } },
          orderBy: { publishedAt: 'desc' },
          take: 1,
          select: { publishedAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return webhooks.map(({ publications, ...webhook }) => ({
      ...webhook,
      lastPublishedAt: publications[0]?.publishedAt ?? null,
    }));
  }

  @Post('webhooks')
  async createWebhook(@Body() body: { name: string; webhookUrl: string }) {
    return this.prisma.discordWebhook.create({
      select: publicWebhook,
      data: {
        name: body.name,
        webhookUrl: sealCredential(discordWebhook(body.webhookUrl)),
        isActive: true,
      },
    });
  }

  @Patch('webhooks/:id')
  async updateWebhook(
    @Param('id') id: string,
    @Body() body: { name?: string; webhookUrl?: string; isActive?: boolean },
  ) {
    const data: { name?: string; webhookUrl?: string; isActive?: boolean } = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.webhookUrl) data.webhookUrl = sealCredential(discordWebhook(body.webhookUrl));
    if (body.isActive !== undefined) data.isActive = body.isActive;

    return this.prisma.discordWebhook.update({ where: { id }, data, select: publicWebhook });
  }

  @Delete('webhooks/:id')
  async deleteWebhook(@Param('id') id: string) {
    return this.prisma.discordWebhook.delete({
      where: { id },
      select: { id: true },
    });
  }

  @Post('webhooks/:id/test')
  async testWebhook(@Param('id') id: string) {
    const webhook = await this.prisma.discordWebhook.findUnique({
      where: { id },
    });
    if (!webhook) throw new NotFoundException('Ese webhook ya no existe');

    const testEmbed = {
      title: '🧪 Test de Integración Discord',
      description: 'Si ves esto, la conexión está funcionando correctamente.',
      color: 0x5865f2,
      footer: { text: 'Configuración Elite Rankings' },
      timestamp: new Date().toISOString(),
    };

    const response = await fetch(discordWebhook(readCredential(webhook.webhookUrl)), {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [testEmbed] }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    if (!response) throw new UnprocessableEntityException('No se pudo contactar con Discord. Inténtalo de nuevo.');
    if (!response.ok) {
      throw new UnprocessableEntityException('Discord rechazó el mensaje. Comprueba que el webhook siga existiendo en el canal.');
    }

    return { success: true };
  }
}
