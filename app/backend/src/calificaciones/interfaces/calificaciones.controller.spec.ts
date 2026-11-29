import { CalificacionesService } from '../application/calificaciones.service';
import { RankingMediaService } from '../application/ranking-media.service';
import { Test, TestingModule } from '@nestjs/testing';
import { CalificacionesController } from './calificaciones.controller';

describe('CalificacionesController', () => {
  let controller: CalificacionesController;
  const getRanking = jest.fn().mockResolvedValue([]);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CalificacionesController],
      providers: [
        { provide: CalificacionesService, useValue: { getRanking } },
        { provide: RankingMediaService, useValue: {} },
      ],
    }).compile();

    controller = module.get<CalificacionesController>(CalificacionesController);
  });

  it('passes a validated page and limit to the ranking service', async () => {
    await expect(controller.getRanking('tabla-1', undefined, '10', '2')).resolves.toEqual([]);
    expect(getRanking).toHaveBeenCalledWith('tabla-1', undefined, 10, 2);
  });

  it('rejects an oversized ranking page', async () => {
    await expect(controller.getRanking(undefined, undefined, '101')).rejects.toMatchObject({
      status: 400,
    });
  });
});
