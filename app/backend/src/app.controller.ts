import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

/** Permite comprobar desde fuera qué versión está desplegada. */
const APP_VERSION = '2026.12.21';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getDbStatus() {
    return this.appService.getDbStatus();
  }

  @Get('health')
  getHealth() {
    return {
      status: 'OK',
      version: APP_VERSION,
      database: process.env.DATABASE_URL?.includes('.supabase.com')
        ? 'supabase'
        : 'local',
      timestamp: new Date().toISOString(),
    };
  }
}
