import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Header,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { JuegosService } from '../application/juegos.service';
import { CreateJuegoDto } from '../application/dto/create-juego.dto';
import { UpdateJuegoDto } from '../application/dto/update-juego.dto';

import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/guards/roles.decorator';

@Controller('juegos')
export class JuegosController {
  constructor(private readonly juegosService: JuegosService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EDITOR')
  create(@Body(new ValidationPipe({ whitelist: true })) dto: CreateJuegoDto) {
    return this.juegosService.create(dto);
  }

  @Get()
  @Header('Cache-Control', 'private, max-age=30')
  findAll() {
    return this.juegosService.findAll();
  }

  @Get(':idOrSlug')
  findOne(@Param('idOrSlug') idOrSlug: string) {
    return this.juegosService.findOne(idOrSlug);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EDITOR')
  update(@Param('id') id: string, @Body(new ValidationPipe({ whitelist: true })) updateJuegoDto: UpdateJuegoDto) {
    return this.juegosService.update(id, updateJuegoDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EDITOR')
  remove(@Param('id') id: string) {
    return this.juegosService.remove(id);
  }
}
