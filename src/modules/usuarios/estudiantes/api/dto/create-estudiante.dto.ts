import {
  IsBoolean,
  IsDate,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';
import { DatosRegistroEstudiante } from '../../dominio/estudiante.types.js';

export class CreateEstudianteDto implements DatosRegistroEstudiante {
  @ApiProperty({
    description: 'Código único institucional del estudiante',
    example: 'EST-2026-001',
  })
  @IsString({ message: 'El código de estudiante debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El código de estudiante es obligatorio' })
  codigoEstudiante: string;

  @ApiPropertyOptional({
    description: 'Identificador UUID del apoderado si se vincula al crearlo',
    example: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
  })
  @IsOptional()
  @IsUUID('4', { message: 'apoderadoId debe ser un UUID v4 válido' })
  apoderadoId?: string;

  @ApiPropertyOptional({
    description: 'Parentesco con el apoderado',
    enum: parentesco,
    example: parentesco.TUTOR_LEGAL,
  })
  @IsOptional()
  @IsEnum(parentesco, { message: 'El parentesco no es un valor válido' })
  parentesco?: parentesco;

  @ApiPropertyOptional({
    description: 'Indica si este apoderado es el principal',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'esPrincipal debe ser un valor booleano' })
  esPrincipal?: boolean;

  @ApiProperty({
    description: 'Nombres de la persona',
    example: 'Mateo Alejandro',
  })
  @IsString({ message: 'Los nombres deben ser una cadena de texto' })
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  nombres: string;

  @ApiProperty({
    description: 'Apellido paterno de la persona',
    example: 'García',
  })
  @IsString({ message: 'El apellido paterno debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El apellido paterno es obligatorio' })
  apellidoPaterno: string;

  @ApiPropertyOptional({
    description: 'Apellido materno de la persona',
    example: 'Mendoza',
  })
  @IsOptional()
  @IsString({ message: 'El apellido materno debe ser una cadena de texto' })
  apellidoMaterno?: string;

  @ApiProperty({
    description: 'Documento Nacional de Identidad (8 dígitos)',
    example: '76543210',
  })
  @IsString({ message: 'El DNI debe ser una cadena de texto' })
  @Length(8, 8, { message: 'El DNI debe contener exactamente 8 dígitos' })
  dni: string;

  @ApiPropertyOptional({
    description: 'Fecha de nacimiento de la persona',
    example: '2012-04-15T00:00:00.000Z',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  fechaNacimiento?: Date;

  @ApiPropertyOptional({
    description: 'Género de la persona',
    example: 'Masculino',
  })
  @IsOptional()
  @IsString({ message: 'El género debe ser una cadena de texto' })
  genero?: string;

  @ApiPropertyOptional({
    description: 'Dirección de residencia',
    example: 'Av. Las Palmeras 123, Los Olivos',
  })
  @IsOptional()
  @IsString({ message: 'La dirección debe ser una cadena de texto' })
  direccion?: string;

  @ApiPropertyOptional({
    description: 'Teléfono de contacto',
    example: '912345678',
  })
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  telefono?: string;

  @ApiPropertyOptional({
    description: 'Correo electrónico de contacto',
    example: 'mateo.garcia@colegio.edu.pe',
  })
  @IsOptional()
  @IsEmail({}, { message: 'El correo electrónico no tiene un formato válido' })
  correo?: string;
}
