import {
  Controller,
  Post,
  Body,
  UnauthorizedException,
  Get,
  Req,
  Res,
  Delete,
  Header,
  HttpCode,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { requireFrontendOrigin, SESSION_COOKIE, sessionCookieOptions, setSessionCookie } from './session-cookie';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  async login(@Body() body: { email?: string; password?: string }) {
    return this.authService.login(await this.validateCredentials(body));
  }

  @Post('renew')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  renew(@Req() request: Request) {
    // La sesión del navegador vive en una cookie httpOnly y no debe convertirse en un token legible.
    const [scheme, token] = (request.get('authorization') ?? '').split(' ');
    if (request.cookies?.[SESSION_COOKIE] || scheme.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Hace falta una sesión de escritorio');
    }
    return this.authService.renew(request.user, token);
  }

  /** El usuario pulsa «Autorizar» en la web, con su sesión del navegador. */
  @Post('desktop/authorize')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  authorizeDesktop(@Req() request: Request, @Body() body: { challenge?: unknown }) {
    if (!request.cookies?.[SESSION_COOKIE]) {
      throw new UnauthorizedException('Autoriza AJDREW Studio desde el navegador.');
    }
    return this.authService.authorizeDesktop(request.user as { id: string }, body?.challenge);
  }

  @Post('desktop/token')
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  redeemDesktop(@Body() body: { code?: unknown; verifier?: unknown }) {
    return this.authService.redeemDesktop(body?.code, body?.verifier);
  }

  @Post('session')
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  async createSession(
    @Body() body: { email?: string; password?: string },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    requireFrontendOrigin(request);
    const result = await this.authService.login(await this.validateCredentials(body), '8h');
    setSessionCookie(response, result.access_token);
    return { user: result.user };
  }

  @Get('session')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'no-store')
  getSession(@Req() request: Request) {
    return { user: request.user };
  }

  @Delete('session')
  @HttpCode(204)
  closeSession(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    requireFrontendOrigin(request);
    response.clearCookie(SESSION_COOKIE, sessionCookieOptions());
  }

  private async validateCredentials(body: { email?: string; password?: string }) {
    if (typeof body?.email !== 'string' || typeof body?.password !== 'string') {
      throw new UnauthorizedException('Credenciales inválidas');
    }
    const user = await this.authService.validateUser(body.email, body.password);
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }
    return user;
  }
}
