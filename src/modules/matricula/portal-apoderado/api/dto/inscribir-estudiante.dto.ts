import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { parentesco } from '@prisma/client';
import type { DatosEstudianteNuevo } from '../../../matriculas/dominio/matricula.types.js';
import { FichaSolicitudDto } from './ficha-solicitud.dto.js';

/** Géneros que se registran en la ficha del estudiante */
export const GENEROS = ['Femenino', 'Masculino'];

/**
 * @description Datos básicos del estudiante nuevo
 */
export class DatosEstudianteNuevoDto implements DatosEstudianteNuevo {
  @ApiProperty({ example: '76543210' })
  @Matches(/^\d{8}$/, { message: 'El DNI del estudiante debe tener 8 dígitos numéricos' })
  dni: string;

  @ApiProperty({ example: 'Lucas Gabriel' })
  @IsString({ message: 'Los nombres deben ser texto' })
  @IsNotEmpty({ message: 'Los nombres del estudiante son obligatorios' })
  @MaxLength(100, { message: 'Los nombres no deben superar los 100 caracteres' })
  nombres: string;

  @ApiProperty({ example: 'Navarro' })
  @IsString({ message: 'El apellido paterno debe ser texto' })
  @IsNotEmpty({ message: 'El apellido paterno es obligatorio' })
  @MaxLength(100, { message: 'El apellido paterno no debe superar los 100 caracteres' })
  apellidoPaterno: string;

  @ApiPropertyOptional({ example: 'Quispe' })
  @IsOptional()
  @IsString({ message: 'El apellido materno debe ser texto' })
  @MaxLength(100, { message: 'El apellido materno no debe superar los 100 caracteres' })
  apellidoMaterno?: string;

  @ApiProperty({ example: '2012-05-12' })
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  fechaNacimiento: Date;

  @ApiPropertyOptional({ enum: GENEROS })
  @IsOptional()
  @IsIn(GENEROS, { message: 'El género debe ser Femenino o Masculino' })
  genero?: string;
}

/**
 * @description Inscripción de un estudiante nuevo por la familia (admisión, AD-H02). Va en el
 * campo `datos` (JSON) de un formulario multipart junto con los documentos PDF.
 */
export class InscribirEstudianteDto {
  @ApiProperty({ type: DatosEstudianteNuevoDto })
  @ValidateNested()
  @Type(() => DatosEstudianteNuevoDto)
  estudiante: DatosEstudianteNuevoDto;

  @ApiProperty({ enum: parentesco, description: 'Parentesco del apoderado con el estudiante' })
  @IsEnum(parentesco, { message: 'Seleccione su parentesco con el estudiante' })
  parentesco: parentesco;

  @ApiProperty({ description: 'Grado al que postula (UUID)' })
  @IsUUID('4', { message: 'Seleccione el grado al que postula' })
  gradoId: string;

  @ApiProperty({ type: FichaSolicitudDto })
  @ValidateNested()
  @Type(() => FichaSolicitudDto)
  ficha: FichaSolicitudDto;
}
