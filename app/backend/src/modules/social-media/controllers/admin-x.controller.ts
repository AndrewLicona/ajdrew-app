import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../../auth/guards/roles.guard';
import { Roles } from '../../../auth/guards/roles.decorator';
import { sealCredential } from '../services/social-credentials';

const publicAccount = { id: true, name: true, isActive: true, createdAt: true } as const;
import { XService } from '../services/x.service';

@Controller('admin/x')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminXController {
  constructor(
    private prisma: PrismaService,
    private xService: XService,
  ) {}

  @Get('accounts')
  async getAccounts() {
    return this.prisma.xAccount.findMany({
      select: publicAccount,
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('accounts')
  async createAccount(
    @Body()
    body: {
      name: string;
      apiKey: string;
      apiSecret: string;
      accessToken: string;
      accessSecret: string;
    },
  ) {
    return this.prisma.xAccount.create({
      select: publicAccount,
      data: {
        name: body.name,
        apiKey: sealCredential(body.apiKey),
        apiSecret: sealCredential(body.apiSecret),
        accessToken: sealCredential(body.accessToken),
        accessSecret: sealCredential(body.accessSecret),
        isActive: true,
      },
    });
  }

  @Patch('accounts/:id')
  async updateAccount(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      apiKey?: string;
      apiSecret?: string;
      accessToken?: string;
      accessSecret?: string;
      isActive?: boolean;
    },
  ) {
    const data: Record<string, string | boolean> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.apiKey) data.apiKey = sealCredential(body.apiKey);
    if (body.apiSecret) data.apiSecret = sealCredential(body.apiSecret);
    if (body.accessToken) data.accessToken = sealCredential(body.accessToken);
    if (body.accessSecret) data.accessSecret = sealCredential(body.accessSecret);
    if (body.isActive !== undefined) data.isActive = body.isActive;

    return this.prisma.xAccount.update({ where: { id }, data, select: publicAccount });
  }

  @Delete('accounts/:id')
  async deleteAccount(@Param('id') id: string) {
    return this.prisma.xAccount.delete({
      where: { id },
      select: { id: true },
    });
  }

  @Post('accounts/:id/test')
  async testAccount(@Param('id') id: string) {
    try {
      return await this.xService.testTweet(id);
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }
}
