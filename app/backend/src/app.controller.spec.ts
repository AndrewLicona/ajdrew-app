import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: AppService,
          useValue: {
            getDbStatus: jest.fn().mockResolvedValue({ status: 'OK' }),
          },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('health', () => {
    const original = process.env.DATABASE_URL;

    afterEach(() => {
      if (original === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = original;
    });

    it.each([
      ['postgresql://u:clave@aws-0.pooler.supabase.com:5432/postgres', 'supabase'],
      ['postgresql://u:clave@db:5432/ajdrew', 'local'],
    ])('reports the database without exposing the URL', (url, database) => {
      process.env.DATABASE_URL = url;
      const health = appController.getHealth();
      expect(health).toMatchObject({ status: 'OK', database });
      expect(JSON.stringify(health)).not.toContain('clave');
    });
  });

  describe('root', () => {
    it('returns the database status', async () => {
      await expect(appController.getDbStatus()).resolves.toEqual({
        status: 'OK',
      });
    });
  });
});
