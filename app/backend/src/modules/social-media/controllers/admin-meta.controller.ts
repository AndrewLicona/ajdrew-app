import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Delete,
  Param,
  HttpException,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../../auth/guards/roles.guard';
import { Roles } from '../../../auth/guards/roles.decorator';
import { sealCredential } from '../services/social-credentials';

const publicAccount = { id: true, name: true, isActive: true, createdAt: true } as const;
const facebookAccount = { ...publicAccount, pageId: true } as const;
const instagramAccount = { ...publicAccount, igAccountId: true } as const;
import { MetaService } from '../services/meta.service';

@Controller('admin/social/meta')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminMetaController {
  constructor(
    private prisma: PrismaService,
    private metaService: MetaService,
  ) {}

  // Facebook Pages
  @Get('facebook/accounts')
  async getFacebookAccounts() {
    return this.prisma.facebookAccount.findMany({
      select: facebookAccount,
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('facebook/accounts')
  async createFacebookAccount(@Body() body: any) {
    try {
      const { id, name, pageId, pageAccessToken } = body;
      if (id) {
        return await this.prisma.facebookAccount.update({
          where: { id },
          data: { name, pageId, pageAccessToken: pageAccessToken ? sealCredential(pageAccessToken) : undefined },
          select: facebookAccount,
        });
      }
      return await this.prisma.facebookAccount.create({
        data: { name, pageId, pageAccessToken: sealCredential(pageAccessToken) },
        select: facebookAccount,
      });
    } catch (error: any) {
      throw new HttpException('No se pudo guardar la cuenta de Facebook', HttpStatus.BAD_REQUEST);
    }
  }

  @Patch('facebook/accounts/:id')
  async updateFacebookAccount(
    @Param('id') id: string,
    @Body() body: { isActive?: boolean },
  ) {
    return this.prisma.facebookAccount.update({
      where: { id },
      data: { isActive: body.isActive },
      select: facebookAccount,
    });
  }

  @Delete('facebook/accounts/:id')
  async deleteFacebookAccount(@Param('id') id: string) {
    return this.prisma.facebookAccount.delete({ where: { id }, select: { id: true } });
  }

  @Post('facebook/:id/test')
  async testFacebook(@Param('id') id: string) {
    try {
      const result = await this.metaService.testFacebook(id);
      return result;
    } catch (error: any) {
      throw new HttpException(
        { success: false, message: error.message },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  // Instagram Accounts
  @Get('instagram/accounts')
  async getInstagramAccounts() {
    return this.prisma.instagramAccount.findMany({
      select: instagramAccount,
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('instagram/accounts')
  async createInstagramAccount(@Body() body: any) {
    try {
      const { name, igAccountId, pageAccessToken } = body;
      return await this.prisma.instagramAccount.create({
        data: { name, igAccountId, pageAccessToken: sealCredential(pageAccessToken) },
        select: instagramAccount,
      });
    } catch (error: any) {
      throw new HttpException('No se pudo guardar la cuenta de Instagram', HttpStatus.BAD_REQUEST);
    }
  }

  @Patch('instagram/accounts/:id')
  async updateInstagramAccount(
    @Param('id') id: string,
    @Body() body: { isActive?: boolean },
  ) {
    return this.prisma.instagramAccount.update({
      where: { id },
      data: { isActive: body.isActive },
      select: instagramAccount,
    });
  }

  @Delete('instagram/accounts/:id')
  async deleteInstagramAccount(@Param('id') id: string) {
    return this.prisma.instagramAccount.delete({ where: { id }, select: { id: true } });
  }

  @Post('instagram/:id/test')
  async testInstagram(@Param('id') id: string) {
    try {
      const result = await this.metaService.testInstagram(id);
      return result;
    } catch (error: any) {
      throw new HttpException(
        { success: false, message: error.message },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }
}
