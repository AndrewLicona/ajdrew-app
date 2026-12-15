import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { setSessionCookie } from '../auth/session-cookie';
import { AuthGoogleService } from './auth-google.service';
import { GoogleOAuthGuard } from './google-oauth.guard';

@Controller('auth/google')
export class AuthGoogleController {
  constructor(private readonly authGoogleService: AuthGoogleService) {}

  @Get()
  @UseGuards(GoogleOAuthGuard)
  googleAuth() {}

  @Get('callback')
  @UseGuards(GoogleOAuthGuard)
  async googleAuthCallback(@Req() request: Request, @Res() response: Response) {
    const frontend = process.env.FRONTEND_URL || 'https://ajdrew.site';
    try {
      const result = await this.authGoogleService.handleGoogleLogin(request.user as { email?: string; emailVerified?: boolean } | undefined);
      setSessionCookie(response, result.access_token);
      response.redirect(`${frontend}/auth/callback`);
    } catch {
      response.redirect(`${frontend}/login?error=google_access`);
    }
  }
}
