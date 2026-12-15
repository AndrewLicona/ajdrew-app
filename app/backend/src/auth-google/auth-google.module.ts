import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthModule } from '../auth/auth.module';
import { GoogleStrategy } from './strategies/google.strategy';
import { AuthGoogleController } from './auth-google.controller';
import { AuthGoogleService } from './auth-google.service';
import { PrismaModule } from '../prisma/prisma.module';
import { GoogleOAuthGuard } from './google-oauth.guard';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    AuthModule,
    PrismaModule,
  ],
  controllers: [AuthGoogleController],
  providers: [GoogleStrategy, AuthGoogleService, GoogleOAuthGuard],
  exports: [AuthGoogleService],
})
export class AuthGoogleModule {}
