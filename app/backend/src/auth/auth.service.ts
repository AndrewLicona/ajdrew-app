import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsuariosService } from '../usuarios/usuarios.service';
import * as bcrypt from 'bcryptjs';

const MAX_DESKTOP_SESSION = 90 * 24 * 60 * 60;

@Injectable()
export class AuthService {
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
