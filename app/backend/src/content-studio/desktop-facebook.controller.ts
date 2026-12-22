import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { DesktopFacebookService } from './desktop-facebook.service';

@Controller('content-studio/desktop/facebook')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DesktopFacebookController {
  constructor(private readonly facebook: DesktopFacebookService) {}

  @Get('pages')
  @Roles('ADMIN', 'EDITOR')
  pages() {
    return this.facebook.pages();
  }

  @Get('publications')
  @Roles('ADMIN', 'EDITOR')
  publications() {
    return this.facebook.publications();
  }

  @Post('publications')
  @Roles('ADMIN', 'EDITOR')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 4 } }))
  publish(
    @Req() request: { user: { userId?: string; sub?: string; id?: string } },
    @UploadedFile() image: { buffer: Buffer } | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const actor = request.user.userId ?? request.user.sub ?? request.user.id;
    if (!actor || !image?.buffer) {
      throw new BadRequestException('Hace falta una sesión válida y una imagen.');
    }
    return this.facebook.accept(String(actor), image.buffer, body);
  }

  @Post('publications/:id/cancel')
  @Roles('ADMIN', 'EDITOR')
  cancel(@Param('id') id: string) {
    return this.facebook.cancel(id);
  }
}
