import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsuariosService } from '../usuarios/usuarios.service';
import * as bcrypt from 'bcryptjs';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const MAX_DESKTOP_SESSION = 90 * 24 * 60 * 60;

function desktopCodeSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET environment variable is required');
  return createHmac('sha256', secret).update('ajdrew-studio-code').digest('hex');
}

@Injectable()
export class AuthService {
  /** Códigos de escritorio ya canjeados, con su vencimiento. */
  private readonly usedCodes = new Map<string, number>();

  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly jwtService: JwtService,
  ) {}

  async validateUser(email: string, pass: string): Promise<any> {
    const user = await this.usuariosService.findByEmail(email);
    if (user && (await bcrypt.compare(pass, user.password))) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  /**
   * Código de dos minutos que AJDREW Studio canjea por su sesión. Solo sirve junto al verificador
   * que Studio guarda en memoria, y va firmado con otra clave para que no valga como sesión.
   */
  async authorizeDesktop(user: { id: string }, challenge: unknown) {
    if (typeof challenge !== 'string' || !/^[\w-]{43}$/.test(challenge)) {
      throw new BadRequestException('La solicitud de AJDREW Studio no es válida.');
    }
    return {
      code: this.jwtService.sign(
        { sub: user.id, challenge, jti: randomUUID() },
        { secret: desktopCodeSecret(), expiresIn: '2m' },
      ),
    };
  }

  async redeemDesktop(code: unknown, verifier: unknown) {
    const rejected = new UnauthorizedException('La autorización venció. Vuelve a pulsar Conectar con AJDREW.');
    if (typeof code !== 'string' || typeof verifier !== 'string') throw rejected;
    let claims: { sub: string; challenge: string; jti: string; exp: number };
    try {
      claims = this.jwtService.verify(code, { secret: desktopCodeSecret() });
    } catch {
      throw rejected;
    }
    const received = createHash('sha256').update(verifier).digest();
    const expected = Buffer.from(claims.challenge, 'base64url');
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw rejected;
    const now = Date.now() / 1000;
    for (const [id, expires] of this.usedCodes) if (expires < now) this.usedCodes.delete(id);
    if (this.usedCodes.has(claims.jti)) throw rejected;
    this.usedCodes.set(claims.jti, claims.exp);
    const user = await this.usuariosService.findById(claims.sub);
    if (!user) throw rejected;
    return this.login(user);
  }

  /** Prolonga una sesión de escritorio vigente, hasta 90 días desde el inicio de sesión con contraseña. */
  async renew(user: any, token: string) {
    const { iat, authTime = iat } = this.jwtService.verify<{ iat: number; authTime?: number }>(token);
    if (Date.now() / 1000 - authTime > MAX_DESKTOP_SESSION) {
      throw new UnauthorizedException('La sesión venció. Vuelve a iniciar sesión.');
    }
    return this.login(user, '7d', authTime);
  }

  async login(user: any, expiresIn: '8h' | '7d' = '7d', authTime = Math.floor(Date.now() / 1000)) {
    const payload = { email: user.email, sub: user.id, rol: user.rol, authTime };
    return {
      access_token: this.jwtService.sign(payload, { expiresIn }),
      user: {
        id: user.id,
        email: user.email,
        nombre: user.nombre,
        rol: user.rol,
      },
    };
  }
}
