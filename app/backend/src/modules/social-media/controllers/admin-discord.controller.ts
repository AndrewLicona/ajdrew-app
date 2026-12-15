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
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../../auth/guards/roles.guard';
import { Roles } from '../../../auth/guards/roles.decorator';
import { DiscordService } from '../services/discord.service';
import { readCredential, sealCredential } from '../services/social-credentials';

const publicWebhook = { id: true, name: true, isActive: true, createdAt: true, lastPublishedAt: true } as const;

function discordWebhook(url: string) {
  if (typeof url !== 'string' || !/^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(url)) {
    throw new BadRequestException('Usa la URL oficial del webhook de Discord');
  }
  return url;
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
    return this.prisma.discordWebhook.findMany({
      select: publicWebhook,
      orderBy: { createdAt: 'desc' },
    });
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
    if (!webhook) throw new Error('Webhook not found');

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
    });

    return { success: response.ok };
  }
}
