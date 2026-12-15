import { ForbiddenException } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';

export const SESSION_COOKIE = 'ajdrew_session';
const SESSION_DURATION = 8 * 60 * 60 * 1000;

export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.FRONTEND_URL?.startsWith('https://') ?? process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api',
  };
}

export function setSessionCookie(response: Response, token: string) {
  response.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions(), maxAge: SESSION_DURATION });
}

export function requireFrontendOrigin(request: Request) {
  const origin = request.get('origin');
  const configuredOrigin = new URL(process.env.FRONTEND_URL || 'http://localhost:3001').origin;
  const requestOrigin = `${request.protocol}://${request.get('host')}`;
  if (origin && (origin === configuredOrigin || origin === requestOrigin)) return;
  throw new ForbiddenException('Origen de la solicitud inválido');
}

export function createOAuthState(response: Response, cookieName: string) {
  const state = randomBytes(32).toString('hex');
  response.cookie(cookieName, state, { ...sessionCookieOptions(), maxAge: 10 * 60 * 1000 });
  return state;
}

export function verifyOAuthState(request: Request, response: Response, cookieName: string) {
  const expected = request.cookies?.[cookieName];
  const received = request.query.state;
  response.clearCookie(cookieName, sessionCookieOptions());
  const statePattern = /^[a-f0-9]{64}$/;
  return typeof expected === 'string' && typeof received === 'string'
    && statePattern.test(expected) && statePattern.test(received)
    && timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}
