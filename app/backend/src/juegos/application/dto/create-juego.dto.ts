import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateJuegoDto {
  @IsString()
  @IsNotEmpty()
  nombre: string;
  @IsString()
  @IsNotEmpty()
  slug: string;
  @IsOptional()
  @IsString()
  descripcion?: string;
  @IsOptional()
  @IsString()
  image?: string;
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
