import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';

interface GoogleUser {
  email?: string;
  emailVerified?: boolean;
}

@Injectable()
export class AuthGoogleService {
  constructor(private readonly prisma: PrismaService, private readonly auth: AuthService) {}

  async handleGoogleLogin(profile: GoogleUser | undefined) {
    if (!profile?.email || profile.emailVerified !== true) {
      throw new ForbiddenException('Google no verificó el correo');
    }

    const user = await this.prisma.usuario.findUnique({ where: { email: profile.email } });
    if (!user || !['ADMIN', 'EDITOR'].includes(user.rol)) {
      throw new ForbiddenException('Cuenta sin acceso al panel');
    }
    return this.auth.login(user, '8h');
  }
}
