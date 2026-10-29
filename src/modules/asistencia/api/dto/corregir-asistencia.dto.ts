import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { EstadoAsistencia } from '../../dominio/tipos/asistencia.types.js';
import {
  ESTADOS_ASISTENCIA,
  MAX_ALUMNOS_POR_ENVIO,
  MAX_CARACTERES_OBSERVACION,
} from './estados-asistencia.js';
import { SinMatriculasRepetidas } from './sin-matriculas-repetidas.decorator.js';

/**
 * @description Cambio sobre la asistencia de un alumno: solo trae lo que se modifica. El estado
 * solo es indispensable para un alumno que todavía no tiene registro hoy.
 */
export class CambioAsistenciaDto {
  @ApiProperty({ description: 'Matrícula del alumno en la sección' })
  @IsUUID(undefined, { message: 'matriculaId debe ser un UUID.' })
  matriculaId: string;

  @ApiPropertyOptional({ enum: ESTADOS_ASISTENCIA, example: 'TARDANZA' })
  // IsOptional también omitiría null; aquí solo se omite cuando el estado no viene.
  @ValidateIf((_, valor) => valor !== undefined)
  @IsIn(ESTADOS_ASISTENCIA, { message: 'El estado debe ser PRESENTE, TARDANZA o AUSENTE.' })
  estado?: EstadoAsistencia;

  @ApiPropertyOptional({
    description: 'Nueva observación; null o vacía la borra, y si se omite no cambia',
    type: String,
    maxLength: MAX_CARACTERES_OBSERVACION,
    nullable: true,
  })
  @IsOptional()
  @IsString({ message: 'La observación debe ser un texto.' })
  @MaxLength(MAX_CARACTERES_OBSERVACION, {
    message: `La observación no puede superar los ${MAX_CARACTERES_OBSERVACION} caracteres.`,
  })
  observacion?: string | null;
}

/**
 * @description Correcciones a la asistencia que se registró hoy.
 */
export class CorregirAsistenciaDto {
  @ApiProperty({
    description: 'Cambios por alumno; solo se escriben los que difieren de lo guardado',
    type: () => [CambioAsistenciaDto],
    maxItems: MAX_ALUMNOS_POR_ENVIO,
  })
  @IsArray({ message: 'cambios debe ser una lista.' })
  @ArrayMaxSize(MAX_ALUMNOS_POR_ENVIO, {
    message: `No se pueden enviar más de ${MAX_ALUMNOS_POR_ENVIO} alumnos a la vez.`,
  })
  @SinMatriculasRepetidas({ message: 'No se puede repetir un alumno en la lista.' })
  @ValidateNested({ each: true })
  @Type(() => CambioAsistenciaDto)
  cambios: CambioAsistenciaDto[];
}
