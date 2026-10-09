import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DatosRegistroDocente } from '../../dominio/docente.types.js';

/**
 * @description DTO para el registro integral de un docente con sus datos personales y especialidades
 */
export class CreateDocenteDto implements DatosRegistroDocente {
  @ApiProperty({
    description: 'Nombres de la persona',
    example: 'Juan Carlos',
  })
  @IsString({ message: 'Los nombres deben ser una cadena de texto' })
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  nombres: string;

  @ApiProperty({
    description: 'Apellido paterno de la persona',
    example: 'Pérez',
  })
  @IsString({ message: 'El apellido paterno debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El apellido paterno es obligatorio' })
  apellidoPaterno: string;

  @ApiPropertyOptional({
    description: 'Apellido materno de la persona',
    example: 'Rodríguez',
  })
  @IsOptional()
  @IsString({ message: 'El apellido materno debe ser una cadena de texto' })
  apellidoMaterno?: string;

  @ApiProperty({
    description: 'Documento Nacional de Identidad (8 dígitos)',
    example: '45678912',
  })
  @IsString({ message: 'El DNI debe ser una cadena de texto' })
  @Length(8, 8, { message: 'El DNI debe contener exactamente 8 dígitos' })
  dni: string;

  @ApiProperty({
    description: 'Fecha de nacimiento de la persona',
    example: '1985-05-12T00:00:00.000Z',
  })
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  fechaNacimiento: Date;

  @ApiProperty({
    description: 'Género de la persona',
    example: 'Masculino',
  })
  @IsString({ message: 'El género debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El género es obligatorio' })
  genero: string;

  @ApiPropertyOptional({
    description: 'Dirección de residencia',
    example: 'Av. Universitaria 1801, San Miguel',
  })
  @IsOptional()
  @IsString({ message: 'La dirección debe ser una cadena de texto' })
  direccion?: string;

  @ApiPropertyOptional({
    description: 'Teléfono de contacto',
    example: '987654321',
  })
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  telefono?: string;

  @ApiPropertyOptional({
    description: 'Correo electrónico de contacto',
    example: 'juan.perez@colegio.edu.pe',
  })
  @IsOptional()
  @IsEmail({}, { message: 'El correo electrónico no tiene un formato válido' })
  correo?: string;

  @ApiProperty({
    description: 'Código institucional asignado al docente',
    example: 'DOC-2026-001',
  })
  @IsString({ message: 'El código docente debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El código docente es obligatorio' })
  codigoDocente: string;

  @ApiProperty({
    description: 'Fecha de ingreso a la institución educativa',
    example: '2026-03-01T00:00:00.000Z',
  })
  @Type(() => Date)
  @IsDate({ message: 'La fecha de ingreso debe ser una fecha válida' })
  fechaIngreso: Date;

  @ApiPropertyOptional({
    description: 'Estado activo del docente (por defecto true)',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'El estado activo debe ser un valor booleano' })
  activo?: boolean;

  @ApiProperty({
    description:
      'Identificadores UUID v4 de los componentes curriculares (especialidades) asignados al docente',
    example: [
      'c8b5e9f1-3d2a-4f5b-9c7e-1a2b3c4d5e6f',
      'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    ],
    isArray: true,
  })
  @IsArray({ message: 'componentesCurricularesIds debe ser un arreglo de UUIDs' })
  @ArrayNotEmpty({
    message: 'Debe asociar al menos un componente curricular (especialidad) al docente',
  })
  @ArrayUnique({
    message: 'No se permiten identificadores duplicados en componentesCurricularesIds',
  })
  @IsUUID('4', {
    each: true,
    message: 'Cada identificador de componente curricular debe ser un UUID v4 válido',
  })
  componentesCurricularesIds: string[];
}

