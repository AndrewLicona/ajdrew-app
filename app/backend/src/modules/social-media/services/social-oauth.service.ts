import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { sealCredential } from './social-credentials';

export enum SocialProvider {
  Discord = 'discord',
  Facebook = 'facebook',
}

export function frontendOrigin() {
  return new URL(process.env.FRONTEND_URL || 'http://localhost:3001').origin;
}

export function metaGraphVersion() {
  return process.env.META_GRAPH_VERSION || 'v27.0';
}

const publishingPermissions = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];
const publishingTasks = ['CREATE_CONTENT', 'PROFILE_PLUS_CREATE_CONTENT', 'PROFILE_PLUS_FULL_CONTROL'];
const discordTokenUrl = 'https://discord.com/api/v10/oauth2/token';
const numericId = /^\d+$/;

interface FacebookPage {
  id: string;
  name: string;
  access_token: string;
  tasks: string[];
}

@Injectable()
export class SocialOAuthService {
  constructor(private readonly prisma: PrismaService) {}

  isConfigured(provider: SocialProvider) {
    return this.setup(provider).available;
  }

  /** Datos para configurar la conexión. Solo nombres de variables, nunca sus valores. */
  setup(provider: SocialProvider) {
    const { prefix, clientId, clientSecret, redirectUri } = this.config(provider);
    const missing: string[] = [];
    if (!clientId) missing.push(prefix + '_CLIENT_ID');
    if (!clientSecret) missing.push(prefix + '_CLIENT_SECRET');
    if (!/^[\da-f]{64}$/i.test(process.env.SOCIAL_CREDENTIALS_KEY || '')) missing.push('SOCIAL_CREDENTIALS_KEY');
    return { available: missing.length === 0, missing, redirectUri };
  }

  authorizationUrl(provider: SocialProvider, state: string) {
    if (!this.isConfigured(provider)) throw new ServiceUnavailableException('La conexión automática requiere configuración');
    const { clientId, redirectUri } = this.config(provider);
    const isDiscord = provider === SocialProvider.Discord;
    const url = new URL(isDiscord
      ? 'https://discord.com/oauth2/authorize'
      : 'https://www.facebook.com/' + metaGraphVersion() + '/dialog/oauth');
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      state,
    }).toString();
    const configId = process.env.META_LOGIN_CONFIG_ID;
    if (!isDiscord && configId) url.searchParams.set('config_id', configId);
    else url.searchParams.set('scope', isDiscord ? 'webhook.incoming' : publishingPermissions.join(','));
    if (!isDiscord && !configId) url.searchParams.set('auth_type', 'rerequest');
    return url.toString();
  }

  async connectDiscord(code: string) {
    if (!this.isConfigured(SocialProvider.Discord)) throw new ServiceUnavailableException();
    const { clientId, clientSecret, redirectUri } = this.config(SocialProvider.Discord);
    const result = await this.request<{ webhook?: { name?: string; id?: string; token?: string; channel_id?: string } }>(
      discordTokenUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      },
    );
    const webhook = result.webhook;
    if (!webhook?.id || !numericId.test(webhook.id) || !webhook.token || !/^[\w-]+$/.test(webhook.token)
      || !webhook.channel_id || !numericId.test(webhook.channel_id)) {
      throw new BadGatewayException('Discord no entregó un canal autorizado');
    }
    const channelId = webhook.channel_id;
    const webhookUrl = sealCredential('https://discord.com/api/webhooks/' + webhook.id + '/' + webhook.token);
    await this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`discord:${channelId}`}))`;
      const existing = await db.discordWebhook.findFirst({
        where: { channelId },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      });
      if (existing) await db.discordWebhook.update({ where: { id: existing.id }, data: { webhookUrl } });
      else await db.discordWebhook.create({
        data: { name: webhook.name || 'Canal de Discord', channelId, webhookUrl },
      });
    });
  }

  async exchangeFacebookCode(code: string) {
    if (!this.isConfigured(SocialProvider.Facebook)) throw new ServiceUnavailableException();
    const { clientId, clientSecret, redirectUri } = this.config(SocialProvider.Facebook);
    const exchangeUrl = this.metaUrl('/oauth/access_token');
    exchangeUrl.search = new URLSearchParams({
      client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, code,
    }).toString();
    const short = await this.request<{ access_token?: string }>(exchangeUrl);
    if (!short.access_token) throw new BadGatewayException('Facebook no entregó el permiso solicitado');
    exchangeUrl.search = new URLSearchParams({
      client_id: clientId, client_secret: clientSecret,
      grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token,
    }).toString();
    const long = await this.request<{ access_token?: string }>(exchangeUrl);
    if (!long.access_token) throw new BadGatewayException('No se pudo prolongar el permiso de Facebook');
    const permissions = await this.request<{ data?: { permission: string; status: string }[] }>(this.metaUrl('/me/permissions'), {
      headers: { Authorization: 'Bearer ' + long.access_token },
    });
    const granted = (permissions.data || []).filter(entry => entry.status === 'granted').map(entry => entry.permission);
    if (!publishingPermissions.every(permission => granted.includes(permission))) {
      throw new BadGatewayException('Facebook no concedió todos los permisos de publicación');
    }
    return long.access_token;
  }

  async facebookPages(userToken: string): Promise<FacebookPage[]> {
    const pages = new Map<string, FacebookPage>();
    const url = this.metaUrl('/me/accounts');
    url.search = new URLSearchParams({ fields: 'id,name,access_token,tasks', limit: '100' }).toString();
    const headers = { Authorization: 'Bearer ' + userToken };

    const seenCursors = new Set<string>();
    for (;;) {
      const result = await this.request<{
        data?: FacebookPage[];
        paging?: { next?: string; cursors?: { after?: string } };
      }>(url, { headers });
      for (const page of result.data || []) {
        if (numericId.test(page.id) && page.name && page.access_token
          && page.tasks?.some(task => publishingTasks.includes(task))) pages.set(page.id, page);
      }
      const next = result.paging?.next && result.paging.cursors?.after;
      if (!next || seenCursors.has(next)) break;
      seenCursors.add(next);
      url.searchParams.set('after', next);
    }

    return [...pages.values()];
  }

  async connectFacebook(page: FacebookPage) {
    if (!this.isConfigured(SocialProvider.Facebook)) throw new ServiceUnavailableException();
    const pageAccessToken = sealCredential(page.access_token);
    await this.prisma.$transaction(async db => {
      await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`facebook:${page.id}`}))`;
      const existing = await db.facebookAccount.findFirst({
        where: { pageId: page.id },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      });
      if (existing) await db.facebookAccount.update({ where: { id: existing.id }, data: { pageAccessToken } });
      else await db.facebookAccount.create({ data: { name: page.name, pageId: page.id, pageAccessToken } });
    });
  }

  private config(provider: SocialProvider) {
    const prefix = provider === SocialProvider.Discord ? 'DISCORD' : 'META';
    return {
      prefix,
      clientId: process.env[prefix + '_CLIENT_ID'] || '',
      clientSecret: process.env[prefix + '_CLIENT_SECRET'] || '',
      redirectUri: frontendOrigin() + '/api/admin/social/connect/' + provider + '/callback',
    };
  }

  private metaUrl(path: string) {
    return new URL('/' + metaGraphVersion() + path, 'https://graph.facebook.com');
  }

  private async request<T>(url: string | URL, options?: RequestInit): Promise<T> {
    try {
      const result = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(10000) });
      if (result.ok) return await result.json() as T;
    } catch {
      // Provider errors can include credentials or the authorization code.
    }
    throw new BadGatewayException('La plataforma no completó la autorización');
  }
}
