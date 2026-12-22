import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import type { UsuariosService } from '../usuarios/usuarios.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SESSION_COOKIE } from './session-cookie';

const user = { id: 'editor-1', email: 'editor@example.test', nombre: 'Editor', rol: 'EDITOR' };
const verifier = 'v'.repeat(43);
const challenge = createHash('sha256').update(verifier).digest('base64url');

describe('desktop authorisation', () => {
  const previous = process.env.JWT_SECRET;
  beforeAll(() => { process.env.JWT_SECRET = 'test-secret'; });
  afterAll(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const jwt = new JwtService({ secret: 'test-secret' });
  const users = { findById: async () => user } as unknown as UsuariosService;
  const controller = new AuthController(new AuthService(users, jwt));
  const browser = { user, cookies: { [SESSION_COOKIE]: 'x' } } as unknown as Request;

  it('gives Studio a session once, and only with its verifier', async () => {
    const { code } = await controller.authorizeDesktop(browser, { challenge });
    await expect(controller.redeemDesktop({ code, verifier: 'otro' })).rejects.toThrow(UnauthorizedException);
    const session = await controller.redeemDesktop({ code, verifier });
    expect(jwt.verify(session.access_token).sub).toBe(user.id);
    await expect(controller.redeemDesktop({ code, verifier })).rejects.toThrow(UnauthorizedException);
  });

  it('keeps codes and sessions apart', async () => {
    const { code } = await controller.authorizeDesktop(browser, { challenge });
    expect(() => jwt.verify(code)).toThrow();
    const session = jwt.sign({ sub: user.id, challenge, jti: 'x' });
    await expect(controller.redeemDesktop({ code: session, verifier })).rejects.toThrow(UnauthorizedException);
  });

  it('needs the browser session', () => {
    const request = { user, cookies: {} } as unknown as Request;
    expect(() => controller.authorizeDesktop(request, { challenge })).toThrow(UnauthorizedException);
  });
});
