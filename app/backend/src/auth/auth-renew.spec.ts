import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { UsuariosService } from '../usuarios/usuarios.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SESSION_COOKIE } from './session-cookie';

const DAY = 24 * 60 * 60;
const user = { id: 'editor-1', email: 'editor@example.test', nombre: 'Editor', rol: 'EDITOR' };

describe('desktop session renewal', () => {
  const jwt = new JwtService({ secret: 'test-secret' });
  const controller = new AuthController(new AuthService({} as UsuariosService, jwt));
  const request = (token: string, cookies = {}) =>
    ({ user, cookies, get: () => `Bearer ${token}` }) as unknown as Request;
  const now = () => Math.floor(Date.now() / 1000);

  it('issues a fresh token and keeps the original login time', async () => {
    const authTime = now() - 30 * DAY;
    const token = jwt.sign({ sub: user.id, authTime }, { expiresIn: '1h' });
    const renewed = jwt.verify((await controller.renew(request(token))).access_token);
    expect(renewed.authTime).toBe(authTime);
    expect(renewed.exp).toBeGreaterThan(now() + 6 * DAY);
  });

  it('requires a password again after 90 days', async () => {
    const token = jwt.sign({ sub: user.id, authTime: now() - 91 * DAY }, { expiresIn: '1h' });
    await expect(controller.renew(request(token))).rejects.toThrow(UnauthorizedException);
  });

  it('never turns a browser cookie into a readable token', () => {
    const token = jwt.sign({ sub: user.id }, { expiresIn: '1h' });
    expect(() => controller.renew(request(token, { [SESSION_COOKIE]: token }))).toThrow(UnauthorizedException);
  });
});
