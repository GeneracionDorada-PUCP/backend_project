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
import { DatosRegistroApoderado } from '../../dominio/apoderado.types.js';

export class CreateApoderadoDto implements DatosRegistroApoderado {
  @ApiProperty({
    description: 'Nombres de la persona',
    example: 'Carlos Alberto',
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
    example: 'Torres',
  })
  @IsOptional()
  @IsString({ message: 'El apellido materno debe ser una cadena de texto' })
  apellidoMaterno?: string;

  @ApiProperty({
    description: 'Documento Nacional de Identidad (8 dígitos)',
    example: '45678901',
  })
  @IsString({ message: 'El DNI debe ser una cadena de texto' })
  @Length(8, 8, { message: 'El DNI debe contener exactamente 8 dígitos' })
  dni: string;

  @ApiPropertyOptional({
    description: 'Fecha de nacimiento de la persona',
    example: '1980-08-20T00:00:00.000Z',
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
    example: '987654321',
  })
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  telefono?: string;

  @ApiPropertyOptional({
    description: 'Correo electrónico de contacto',
    example: 'carlos.garcia@gmail.com',
  })
  @IsOptional()
  @IsEmail({}, { message: 'El correo electrónico no tiene un formato válido' })
  correo?: string;

  @ApiPropertyOptional({
    description: 'Identificador UUID del estudiante a vincular opcionalmente al registrar',
    example: 'b1c2d3e4-f5a6-7b8c-9d0e-1f2a3b4c5d6e',
  })
  @IsOptional()
  @IsUUID('4', { message: 'estudianteId debe ser un UUID v4 válido' })
  estudianteId?: string;

  @ApiPropertyOptional({
    description: 'Parentesco con el estudiante',
    enum: parentesco,
    example: parentesco.PADRE,
  })
  @IsOptional()
  @IsEnum(parentesco, { message: 'El parentesco no es un valor válido' })
  parentesco?: parentesco;

  @ApiPropertyOptional({
    description: 'Indica si este es el apoderado principal del estudiante',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'esPrincipal debe ser un valor booleano' })
  esPrincipal?: boolean;
}
