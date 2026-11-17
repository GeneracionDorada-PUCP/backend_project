import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import type { Parentesco } from '../../dominio/tipos/vinculos.types.js';

/** Máximo de apoderados de un estudiante. */
export const MAXIMO_APODERADOS = 6;

const PARENTESCOS = Object.values(parentesco);

/** Datos de una persona que se crea dentro de un vínculo; los límites de longitud son los de las columnas. */
export class PersonaVinculadaDto {
  @ApiProperty({ example: 'Luis Alberto', maxLength: 100 })
  @IsString({ message: 'Los nombres deben ser una cadena de texto' })
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  @MaxLength(100, { message: 'Los nombres admiten como máximo 100 caracteres' })
  nombres: string;

  @ApiProperty({ example: 'Torres', maxLength: 100 })
  @IsString({ message: 'El apellido paterno debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El apellido paterno es obligatorio' })
  @MaxLength(100, { message: 'El apellido paterno admite como máximo 100 caracteres' })
  apellidoPaterno: string;

  @ApiPropertyOptional({ example: 'Vega', maxLength: 100 })
  @IsOptional()
  @IsString({ message: 'El apellido materno debe ser una cadena de texto' })
  @MaxLength(100, { message: 'El apellido materno admite como máximo 100 caracteres' })
  apellidoMaterno?: string;

  @ApiProperty({ description: 'Documento Nacional de Identidad (8 dígitos)', example: '12345678' })
  @IsString({ message: 'El DNI debe ser una cadena de texto' })
  @Matches(/^\d{8}$/, { message: 'El DNI debe contener exactamente 8 dígitos' })
  dni: string;

  @ApiProperty({ description: 'Fecha de nacimiento (AAAA-MM-DD)', example: '2012-03-01' })
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  fechaNacimiento: Date;

  @ApiPropertyOptional({ example: '987654321', maxLength: 20 })
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  @MaxLength(20, { message: 'El teléfono admite como máximo 20 caracteres' })
  telefono?: string;

  @ApiPropertyOptional({
    description: 'Correo de contacto (no es de acceso)',
    example: 'familia@correo.com',
    maxLength: 150,
  })
  @IsOptional()
  @IsEmail({}, { message: 'El correo de contacto no tiene un formato válido' })
  @MaxLength(150, { message: 'El correo de contacto admite como máximo 150 caracteres' })
  correo?: string;
}

/** Apoderado nuevo: lleva correo de acceso porque recibe una cuenta con contraseña temporal. */
export class ApoderadoNuevoDto extends PersonaVinculadaDto {
  @ApiProperty({
    description: 'Correo de acceso al sistema; también se guarda como correo de la persona',
    example: 'luis@familia.pe',
    maxLength: 150,
  })
  @IsEmail({}, { message: 'El correo de acceso no tiene un formato válido' })
  @MaxLength(150, { message: 'El correo de acceso admite como máximo 150 caracteres' })
  correoAcceso: string;
}

/** Estudiante nuevo: el género es obligatorio y no lleva cuenta de acceso. */
export class EstudianteNuevoDto extends PersonaVinculadaDto {
  @ApiProperty({ example: 'Masculino', maxLength: 20 })
  @IsString({ message: 'El género debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El género es obligatorio' })
  @MaxLength(20, { message: 'El género admite como máximo 20 caracteres' })
  genero: string;
}

/** Un apoderado del estudiante: existente (`apoderadoId`) o nuevo (`nuevo`), uno solo de los dos. */
export class VinculoConApoderadoDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Apoderado existente' })
  @IsOptional()
  @IsUUID('all', { message: 'El apoderado debe ser un identificador UUID válido' })
  apoderadoId?: string;

  @ApiPropertyOptional({ type: ApoderadoNuevoDto, description: 'Apoderado nuevo' })
  @IsOptional()
  @ValidateNested()
  @Type(() => ApoderadoNuevoDto)
  nuevo?: ApoderadoNuevoDto;

  @ApiProperty({ enum: PARENTESCOS, example: 'MADRE' })
  @IsIn(PARENTESCOS, { message: 'El parentesco no es válido' })
  parentesco: Parentesco;

  @ApiProperty({
    description: 'Si es el apoderado principal; solo uno por estudiante',
    example: true,
  })
  @IsBoolean({ message: 'esPrincipal debe ser verdadero o falso' })
  esPrincipal: boolean;
}

/** Un estudiante a cargo del apoderado: existente (`estudianteId`) o nuevo (`nuevo`), uno solo de los dos. */
export class VinculoConEstudianteDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Estudiante existente' })
  @IsOptional()
  @IsUUID('all', { message: 'El estudiante debe ser un identificador UUID válido' })
  estudianteId?: string;

  @ApiPropertyOptional({ type: EstudianteNuevoDto, description: 'Estudiante nuevo' })
  @IsOptional()
  @ValidateNested()
  @Type(() => EstudianteNuevoDto)
  nuevo?: EstudianteNuevoDto;

  @ApiProperty({ enum: PARENTESCOS, example: 'PADRE' })
  @IsIn(PARENTESCOS, { message: 'El parentesco no es válido' })
  parentesco: Parentesco;

  @ApiProperty({
    description:
      'Si este apoderado pasa a ser el principal del estudiante existente; con uno nuevo siempre lo es',
    example: false,
  })
  @IsBoolean({ message: 'esPrincipal debe ser verdadero o falso' })
  esPrincipal: boolean;
}
