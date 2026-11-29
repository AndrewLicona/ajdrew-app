import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { ContentStudioService } from './content-studio.service';
import { ScheduledPublicationsCron } from './scheduled-publications.cron';
import { TemplateRenderer } from './templates/template-renderer.service';

describe('ScheduledPublicationsCron', () => {
  it('dispatches a scheduled record once across concurrent runs', async () => {
    const publication = {
      id: 'scheduled-1',
      estado: 'PROGRAMADO',
      updatedAt: new Date(),
      referenciaTipo: 'ranking',
      referenciaId: 'ranking-1',
      evento: 'ranking_updated',
      plataforma: 'discord',
    };
    const updateMany = jest
      .fn()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    const prisma = {
      socialPublication: {
        findMany: jest.fn().mockResolvedValue([{ id: publication.id }]),
        findUnique: jest.fn().mockResolvedValue(publication),
        updateMany,
      },
      tablaCalificacion: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: publication.referenciaId }),
      },
    } as unknown as PrismaService;
    const events = new EventEmitter2();
    const emit = jest.spyOn(events, 'emit');
    const studio = new ContentStudioService(
      prisma,
      events,
      new TemplateRenderer(),
    );

    await Promise.all([
      new ScheduledPublicationsCron(
        prisma,
        studio,
      ).processScheduledPublications(),
      new ScheduledPublicationsCron(
        prisma,
        studio,
      ).processScheduledPublications(),
    ]);

    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: publication.id,
          estado: 'PROGRAMADO',
          programadoPara: { lte: expect.any(Date) },
        }),
      }),
    );
    expect(emit).toHaveBeenCalledTimes(1);
  });
});
