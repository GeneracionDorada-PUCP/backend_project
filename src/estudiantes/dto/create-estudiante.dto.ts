import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  IsEmail,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import { estado_estudiante } from '@prisma/client';

export class CreateEstudianteDto {
  @IsString()
  @IsNotEmpty()
  codigo_estudiante: string;

  @IsUUID()
  @IsNotEmpty()
  apoderado_id: string;

  @IsOptional()
  @IsEnum(estado_estudiante)
  estado?: estado_estudiante;

  @IsString()
  @IsNotEmpty()
  nombres: string;

  @IsString()
  @IsNotEmpty()
  apellidos: string;

  @IsString()
  @IsNotEmpty()
  dni: string;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  fecha_nacimiento?: Date;

  @IsOptional()
  @IsString()
  genero?: string;

  @IsOptional()
  @IsString()
  direccion?: string;

  @IsOptional()
  @IsString()
  telefono?: string;

  @IsOptional()
  @IsEmail()
  correo?: string;
}
