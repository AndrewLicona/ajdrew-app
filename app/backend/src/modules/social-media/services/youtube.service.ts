import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
// Solo YouTube: 'googleapis' carga los tipos de todas las APIs y la compilación necesita más de 1 GB.
import * as google from 'googleapis/build/src/apis/youtube';
import * as fs from 'fs';
import * as path from 'path';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';

// Configurar ruta de ffmpeg explícitamente para evitar ENOENT
if (ffmpegStatic) {
  // Log the path to help debug
  console.log(`[FFMPEG] Path found: ${ffmpegStatic}`);
  ffmpeg.setFfmpegPath(ffmpegStatic);
}

@Injectable()
export class YoutubeService {
  private readonly logger = new Logger(YoutubeService.name);
  constructor(private prisma: PrismaService) {}

  private createOAuthClient() {
    const redirectUri =
      process.env.YOUTUBE_REDIRECT_URI ||
      `${process.env.FRONTEND_URL || 'https://ajdrew.site'}/api/admin/social/youtube/callback`;
    return new google.auth.OAuth2(
      process.env.YOUTUBE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID,
      process.env.YOUTUBE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET,
      redirectUri,
    );
  }

  async publishPhaseAnnouncement(
    bracketId: string,
    round: number,
    imageUrl: string,
  ) {
    await this.publishVideoFromImage(
      imageUrl,
      `Elite Rankings - Ronda ${round}`,
      `La Ronda ${round} ha comenzado. ¡Ven a votar!`,
      ['EliteRankings', 'Torneo'],
      { bracketId, round }
    );
  }

  async publishVideoFromImage(
    imageUrl: string,
    title: string,
    description: string,
    tags: string[] = [],
    metadata?: { bracketId?: string; round?: number; sorteoId?: string; tutorialId?: string; tablaId?: string }
  ) {
    const id = metadata?.bracketId || metadata?.sorteoId || 'GENERIC';
    const round = metadata?.round || 0;

    const frontendUrl = process.env.FRONTEND_URL || 'https://ajdrew.site';
    let linkUrl = frontendUrl;
    if (metadata?.bracketId && metadata.bracketId !== 'GENERIC' && metadata.bracketId !== 'TEST') {
      linkUrl = `${frontendUrl}/votaciones/${metadata.bracketId}`;
    } else if (metadata?.sorteoId) {
      linkUrl = `${frontendUrl}/sorteos/${metadata.sorteoId}`;
    } else if (metadata?.tutorialId) {
      linkUrl = `${frontendUrl}/tutoriales/${metadata.tutorialId}`;
    } else if (metadata?.tablaId) {
      linkUrl = `${frontendUrl}/calificaciones/${metadata.tablaId}`;
    }

    const fullDescription = `${description}\n\n🔗 Ver más en: ${linkUrl}\n\n#AJDREW #Gaming`;

    const accounts = await this.prisma.youtubeAccount.findMany({
      where: { isActive: true, needsReconnect: false },
    });

    if (accounts.length === 0) return;

    const videoPath = await this.createVideoFromImage(
      imageUrl,
      id,
      round,
    );

    try {
      for (const account of accounts) {
        await this.uploadToYoutube(
          account,
          videoPath,
          title,
          fullDescription,
          tags,
          id,
          round,
        );
      }

      if (fs.existsSync(videoPath)) {
        fs.unlinkSync(videoPath);
      }
    } catch (error: any) {
      this.logger.error(
        `Error in YouTube publication process: ${error.message}`,
      );
      if (fs.existsSync(videoPath)) fs.unlinkSync(videoPath);
      throw error;
    }
  }

  private async createVideoFromImage(
    imageUrl: string,
    bracketId: string,
    round: number,
  ): Promise<string> {
    const tempDir = path.join(process.cwd(), 'temp');
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    const outputPath = path.join(tempDir, `yt_${bracketId}_r${round}_${Date.now()}.mp4`);
    let inputPath = imageUrl;
    let downloadedTempFile: string | null = null;

    // Si es una URL externa (http/https), descargarla primero a disco con stream
    // para evitar que CDN externas (Unsplash, Cloudinary, etc.) bloqueen a ffmpeg por User-Agent o cabeceras
    if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
      const ext = path.extname(new URL(imageUrl).pathname) || '.jpg';
      downloadedTempFile = path.join(tempDir, `img_${Date.now()}${ext}`);
      try {
        const response = await fetch(imageUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        if (!response.ok) {
          throw new Error(`Failed to download image from ${imageUrl}: ${response.statusText}`);
        }
        const arrayBuffer = await response.arrayBuffer();
        fs.writeFileSync(downloadedTempFile, Buffer.from(arrayBuffer));
        inputPath = downloadedTempFile;
      } catch (dlErr: any) {
        this.logger.error(`Error downloading image for ffmpeg: ${dlErr.message}`);
        if (downloadedTempFile && fs.existsSync(downloadedTempFile)) {
          fs.unlinkSync(downloadedTempFile);
        }
        throw dlErr;
      }
    }

    return new Promise((resolve, reject) => {
      this.logger.log(
        `Creating video from image. Input: ${inputPath}, Output: ${outputPath}`,
      );

      ffmpeg(inputPath)
        .inputOptions(['-loop 1', '-t 5'])
        .outputOptions([
          '-c:v libx264',
          '-t 5',
          '-pix_fmt yuv420p',
          '-vf scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black',
        ])
        .on('start', (commandLine) => {
          this.logger.log(`Spawned ffmpeg with command: ${commandLine}`);
        })
        .on('end', () => {
          this.logger.log(`Video created successfully: ${outputPath}`);
          if (downloadedTempFile && fs.existsSync(downloadedTempFile)) {
            try { fs.unlinkSync(downloadedTempFile); } catch {}
          }
          resolve(outputPath);
        })
        .on('error', (err) => {
          this.logger.error(`FFMPEG Error: ${err.message}`);
          if (downloadedTempFile && fs.existsSync(downloadedTempFile)) {
            try { fs.unlinkSync(downloadedTempFile); } catch {}
          }
          reject(err);
        })
        .save(outputPath);
    });
  }

  private async uploadToYoutube(
    account: any,
    videoPath: string,
    title: string,
    description: string,
    tags: string[],
    bracketId: string,
    round: number,
  ) {
    try {
      const client = this.createOAuthClient();
      client.setCredentials({
        access_token: readCredential(account.accessToken),
        refresh_token: readCredential(account.refreshToken),
        expiry_date: account.expiryDate ? Number(account.expiryDate) : undefined,
      });

      // Refrescar token automáticamente si es necesario
      const expiry = account.expiryDate ? Number(account.expiryDate) : 0;
      if (!expiry || Date.now() >= expiry - 60000) {
        const { credentials } = await client.refreshAccessToken();

        await this.prisma.youtubeAccount.updateMany({
          where: { id: account.id, refreshToken: account.refreshToken },
          data: {
            accessToken: credentials.access_token ? sealCredential(credentials.access_token) : undefined,
            refreshToken: credentials.refresh_token ? sealCredential(credentials.refresh_token) : undefined,
            expiryDate: credentials.expiry_date ? BigInt(credentials.expiry_date) : account.expiryDate,
          },
        });
      }

      const youtube = google.youtube({
        version: 'v3',
        auth: client,
      });

      const response = await youtube.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
          snippet: {
            title,
            description,
            tags: [...tags, 'AJDREW', 'EliteRankings'],
            categoryId: '20', // Gaming
          },
          status: {
            privacyStatus: 'public',
            selfDeclaredMadeForKids: false,
          },
        },
        media: {
          body: fs.createReadStream(videoPath),
        },
      });

      if (response.data.id) {
        this.logger.log(
          `YouTube Insert Response: ${JSON.stringify(response.data.status)}`,
        );

        if (bracketId !== 'TEST') {
          await this.prisma.youtubePublication.create({
            data: {
              accountId: account.id,
              bracketId,
              round,
              videoId: response.data.id,
              status: 'published',
              publishedAt: new Date(),
            },
          });
        }

        this.logger.log(
          `Uploaded video to YouTube: https://youtu.be/${response.data.id} for account ${account.name}`,
        );
        return response.data;
      }
      return null;
    } catch (error: any) {
      if (error.response?.data?.error === 'invalid_grant') {
        await this.prisma.youtubeAccount.updateMany({
          where: { id: account.id, refreshToken: account.refreshToken },
          data: { needsReconnect: true },
        });
      }
      this.logger.error(
        `YouTube upload failed for ${account.name}: ${error.message}`,
      );

      if (bracketId !== 'TEST') {
        await this.prisma.youtubePublication.create({
          data: {
            accountId: account.id,
            bracketId,
            round,
            status: 'failed',
            error: error.message,
          },
        });
      }
      throw error;
    }
  }

  async getAuthUrl(state: string) {
    return this.createOAuthClient().generateAuthUrl({
      state,
      access_type: 'offline',
      prompt: 'consent',
      scope: [
        'https://www.googleapis.com/auth/youtube.upload',
        'https://www.googleapis.com/auth/youtube.readonly',
      ],
    });
  }

  async handleCallback(code: string) {
    const client = this.createOAuthClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const youtube = google.youtube({ version: 'v3', auth: client });
    const channelRes = await youtube.channels.list({
      part: ['snippet'],
      mine: true,
    });

    const channel = channelRes.data.items?.[0];
    const channelId = channel?.id;
    if (!channelId || !tokens.access_token) throw new Error('YouTube no devolvió un canal autorizado');
    const accessToken = sealCredential(tokens.access_token);

    return this.prisma.$transaction(async (database) => {
      await database.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'youtube:' + channelId}))`;
      const existing = await database.youtubeAccount.findFirst({
        where: { channelId },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      });
      const refreshToken = tokens.refresh_token ? sealCredential(tokens.refresh_token) : existing?.refreshToken;
      if (!refreshToken || (!tokens.refresh_token && existing?.needsReconnect)) {
        throw new Error('YouTube no entregó un permiso de acceso renovable');
      }
      const data = {
        name: channel.snippet?.title || 'Mi Canal de YouTube',
        channelId,
        accessToken,
        refreshToken,
        needsReconnect: false,
        expiryDate: tokens.expiry_date ? BigInt(tokens.expiry_date) : null,
      };
      return existing
        ? database.youtubeAccount.update({ where: { id: existing.id }, data })
        : database.youtubeAccount.create({ data });
    });
  }

  async testAccountUpload(accountId: string) {
    const account = await this.prisma.youtubeAccount.findUnique({
      where: { id: accountId },
    });

    if (!account) throw new Error('Account not found');

    const testImage =
      'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&q=80&w=1200';
    const videoPath = await this.createVideoFromImage(testImage, 'TEST', 0);

    try {
      const result = await this.uploadToYoutube(
        account,
        videoPath,
        'Elite Rankings - Test Upload',
        'Prueba de automatización de Elite Rankings.',
        [],
        'TEST',
        0,
      );

      if (fs.existsSync(videoPath)) fs.unlinkSync(videoPath);
      return result;
    } catch (error) {
      if (fs.existsSync(videoPath)) fs.unlinkSync(videoPath);
      throw error;
    }
  }
}
import { readCredential, sealCredential } from './social-credentials';
