import {
  BadRequestException, Body, Controller, Get, Header, Param, ParseEnumPipe, Post,
  Req, Res, UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { Roles } from '../../../auth/guards/roles.decorator';
import { RolesGuard } from '../../../auth/guards/roles.guard';
import { createOAuthState, sessionCookieOptions, verifyOAuthState } from '../../../auth/session-cookie';
import { readCredential, sealCredential } from '../services/social-credentials';
import { frontendOrigin, SocialOAuthService, SocialProvider } from '../services/social-oauth.service';

const FACEBOOK_PENDING = 'ajdrew_facebook_pending';
const CHOICE_DURATION = 5 * 60 * 1000;
type AdminRequest = Request & { user: { id: string } };

@Controller('admin/social/connect')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class SocialOAuthController {
  constructor(private readonly oauth: SocialOAuthService) {}

  @Get(':provider/availability')
  @Header('Cache-Control', 'no-store')
  availability(@Param('provider', new ParseEnumPipe(SocialProvider)) provider: SocialProvider) {
    return { available: this.oauth.isConfigured(provider) };
  }

  @Post(':provider/start')
  @Header('Cache-Control', 'no-store')
  start(
    @Param('provider', new ParseEnumPipe(SocialProvider)) provider: SocialProvider,
    @Req() request: AdminRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (provider === SocialProvider.Facebook) response.clearCookie(FACEBOOK_PENDING, sessionCookieOptions());
    const state = createOAuthState(response, this.stateCookie(provider, request));
    return { url: this.oauth.authorizationUrl(provider, state) };
  }

  @Get(':provider/callback')
  async callback(
    @Param('provider', new ParseEnumPipe(SocialProvider)) provider: SocialProvider,
    @Req() request: AdminRequest,
    @Res() response: Response,
  ) {
    const redirect = (result: string) => response.redirect(frontendOrigin() + '/admin/' + provider + '?oauth=' + result);
    response.set('Cache-Control', 'no-store');
    response.set('Referrer-Policy', 'no-referrer');
    const { code, error, iss } = request.query;
    if (!verifyOAuthState(request, response, this.stateCookie(provider, request))) return redirect('error');
    if (error === 'access_denied') return redirect('cancelled');
    if (typeof code !== 'string') return redirect('error');
    try {
      if (provider === SocialProvider.Discord) {
        if (iss !== undefined && iss !== 'https://discord.com') return redirect('error');
        await this.oauth.connectDiscord(code);
        return redirect('connected');
      }

      const token = await this.oauth.exchangeFacebookCode(code);
      const pages = await this.oauth.facebookPages(token);
      if (pages.length === 0) return redirect('no_pages');
      if (pages.length === 1) {
        await this.oauth.connectFacebook(pages[0]);
        return redirect('connected');
      }
      const selection = sealCredential(JSON.stringify({
        token, owner: request.user.id, expiresAt: Date.now() + CHOICE_DURATION,
      }));
      response.cookie(FACEBOOK_PENDING, selection, { ...sessionCookieOptions(), maxAge: CHOICE_DURATION });
      return redirect('choose');
    } catch {
      return redirect('error');
    }
  }

  @Get('facebook/pages')
  @Header('Cache-Control', 'no-store')
  async pages(@Req() request: AdminRequest) {
    const pages = await this.oauth.facebookPages(this.selectionToken(request));
    return pages.map(({ id, name }) => ({ id, name }));
  }

  @Post('facebook/select')
  async select(
    @Body('pageId') pageId: unknown,
    @Req() request: AdminRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const pages = await this.oauth.facebookPages(this.selectionToken(request));
    const page = pages.find(candidate => candidate.id === pageId);
    if (!page) throw new BadRequestException('Selecciona una página que hayas autorizado');
    await this.oauth.connectFacebook(page);
    response.clearCookie(FACEBOOK_PENDING, sessionCookieOptions());
    return { connected: true };
  }

  private stateCookie(provider: SocialProvider, request: AdminRequest) {
    return 'ajdrew_oauth_' + provider + '_' + request.user.id;
  }

  private selectionToken(request: AdminRequest): string {
    try {
      const encrypted = request.cookies?.[FACEBOOK_PENDING];
      if (typeof encrypted !== 'string' || !encrypted.startsWith('ajdrew:v1:')) throw new Error();
      const selection = JSON.parse(readCredential(encrypted));
      if (selection.owner === request.user.id && selection.expiresAt > Date.now()
        && typeof selection.token === 'string') return selection.token;
    } catch {
      // Treat invalid and expired cookies alike.
    }
    throw new BadRequestException('La autorización venció. Vuelve a conectar Facebook.');
  }
}
