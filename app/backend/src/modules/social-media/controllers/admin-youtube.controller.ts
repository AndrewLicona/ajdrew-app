import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Delete,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { YoutubeService } from '../services/youtube.service';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../../auth/guards/roles.guard';
import { Roles } from '../../../auth/guards/roles.decorator';
import { createOAuthState, verifyOAuthState } from '../../../auth/session-cookie';

const oauthCookie = 'ajdrew_youtube_state';
const publicAccount = { id: true, name: true, channelId: true, isActive: true, needsReconnect: true, createdAt: true } as const;

@Controller('admin/social/youtube')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminYoutubeController {
  constructor(
    private prisma: PrismaService,
    private youtubeService: YoutubeService,
  ) {}

  @Get('accounts')
  async getAccounts() {
    return this.prisma.youtubeAccount.findMany({
      select: publicAccount,
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('accounts/:id')
  async updateAccount(
    @Param('id') id: string,
    @Body() body: { isActive?: boolean },
  ) {
    return this.prisma.youtubeAccount.update({
      where: { id },
      data: { isActive: body.isActive },
      select: publicAccount,
    });
  }

  @Delete('accounts/:id')
  async deleteAccount(@Param('id') id: string) {
    return this.prisma.youtubeAccount.delete({ where: { id }, select: { id: true } });
  }

  @Get('auth-url')
  async getAuthUrl(@Res({ passthrough: true }) response: Response) {
    const url = await this.youtubeService.getAuthUrl(createOAuthState(response, oauthCookie));
    return { url };
  }

  @Get('callback')
  async handleCallback(@Query('code') code: string, @Req() request: Request, @Res() res: Response) {
    const frontendUrl = process.env.FRONTEND_URL || 'https://ajdrew.site';
    if (!verifyOAuthState(request, res, oauthCookie) || !code) {
      return res.redirect(`${frontendUrl}/admin/youtube?error=authorization_failed`);
    }
    try {
      await this.youtubeService.handleCallback(code);
      return res.redirect(`${frontendUrl}/admin/youtube?success=true`);
    } catch {
      return res.redirect(`${frontendUrl}/admin/youtube?error=authorization_failed`);
    }
  }

  @Post('accounts/:id/test')
  async testUpload(@Param('id') id: string) {
    try {
      const result: any = await this.youtubeService.testAccountUpload(id);
      return {
        success: true,
        message: 'Video subido correctamente.',
        videoUrl: `https://www.youtube.com/watch?v=${result?.videoId || ''}`,
      };
    } catch (error: any) {
      return {
        success: false,
        message: `Error al subir el video: ${error.message}`,
      };
    }
  }
}
