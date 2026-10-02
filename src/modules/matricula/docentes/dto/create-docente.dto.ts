import {
  IsBoolean,
  IsDate,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateDocenteDto {
  @IsString()
  @IsNotEmpty()
  codigo_docente: string;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  fecha_ingreso?: Date;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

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
