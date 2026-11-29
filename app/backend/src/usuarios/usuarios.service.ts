import { Injectable } from '@nestjs/common';
import { UsuarioRepository } from './infrastructure/persistence/usuario.repository';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class UsuariosService {
  constructor(private readonly usuarioRepository: UsuarioRepository) {}

  async findByEmail(email: string) {
    return this.usuarioRepository.findByEmail(email);
  }

  async findById(id: string) {
    return this.usuarioRepository.findById(id);
  }

  async create(data: Prisma.UsuarioCreateInput) {
    const hashedPassword = await bcrypt.hash(data.password, 10);
    return this.usuarioRepository.create({
      ...data,
      password: hashedPassword,
    });
  }

  async findAll() {
    return this.usuarioRepository.findAll();
  }
}
