// src/calificaciones/infrastructure/persistence/calificacion.repository.ts
import { Prisma } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateCalificacionDto } from '../../application/dto/create-calificacion.dto';

@Injectable()
export class CalificacionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    createCalificacionDto: CreateCalificacionDto,
    ip?: string,
    deviceId?: string,
  ) {
    const data = { ...createCalificacionDto, ip, deviceId };
    if (deviceId) {
      const existingRating = await this.prisma.calificacion.findFirst({
        where: {
          itemId: createCalificacionDto.itemId,
          deviceId: deviceId,
          // Scope to the same tabla so same item can be rated independently per tabla
          tablaId: createCalificacionDto.tablaId ?? null,
        },
      });

      if (existingRating) {
        return this.prisma.calificacion.update({
          where: { id: existingRating.id },
          data: { puntuacion: createCalificacionDto.puntuacion },
        });
      }
    }
    return this.prisma.calificacion.create({ data });
  }

  async findAll() {
    return this.prisma.calificacion.findMany();
  }

  async findOne(id: string) {
    return this.prisma.calificacion.findUnique({ where: { id } });
  }

  async findByDeviceIdAndItemId(deviceId: string, itemId: string) {
    return this.prisma.calificacion.findFirst({
      where: {
        deviceId,
        itemId,
      },
    });
  }

  async updateRating(id: string, puntuacion: number) {
    return this.prisma.calificacion.update({
      where: { id },
      data: { puntuacion },
    });
  }

  async getAverageRating(
    itemId: string,
  ): Promise<{ average: number; count: number }> {
    const result = await this.prisma.calificacion.aggregate({
      _avg: {
        puntuacion: true,
      },
      _count: {
        puntuacion: true,
      },
      where: {
        itemId,
      },
    });
    return {
      average: result._avg.puntuacion ?? 0,
      count: result._count.puntuacion ?? 0,
    };
  }

  async getRanking(
    tablaId?: string,
    limit?: number,
    juegoId?: string,
    page = 1,
  ): Promise<
    Array<{
      itemId: string;
      averageRating: number;
      ratingCount: number;
      itemName: string;
      itemImage?: string;
    }>
  > {
    const where: Prisma.CalificacionWhereInput = {};
    if (tablaId) {
      where.tablaId = tablaId;
      where.item = { tablas: { some: { tablaId } } };
    } else if (juegoId) {
      where.item = { juegoId };
    }

    const rankingData = await this.prisma.calificacion.groupBy({
      by: ['itemId'],
      where,
      _avg: {
        puntuacion: true,
      },
      _count: {
        _all: true,
      },
      orderBy: [{ _avg: { puntuacion: 'desc' } }, { itemId: 'asc' }],
      take: limit,
      skip: limit && page > 1 ? (page - 1) * limit : undefined,
    });

    if (rankingData.length === 0) return [];

    const itemIds = rankingData.map((r) => r.itemId);

    const items = await this.prisma.itemCalificable.findMany({
      where: {
        id: {
          in: itemIds,
        },
      },
      select: {
        id: true,
        nombre: true,
        image: true,
      },
    });

    interface ItemMap {
      id: string;
      nombre: string; // Fix type definition
      image: string | null;
    }

    const itemsMap = new Map<string, ItemMap>(
      items.map((item) => [item.id, item] as [string, ItemMap]),
    );

    // Filter out any items that might have been deleted but still have votes (integrity check)
    // and map to result
    const ranking = rankingData
      .filter((r) => itemsMap.has(r.itemId))
      .map((r) => {
        const item = itemsMap.get(r.itemId);
        return {
          itemId: r.itemId,
          averageRating: r._avg?.puntuacion || 0,
          ratingCount: r._count?._all || 0,
          itemName: item?.nombre || 'Unknown',
          itemImage: item?.image || undefined,
        };
      });

    return ranking;
  }
}
