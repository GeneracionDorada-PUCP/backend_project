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
 * @description Asistencia de un alumno al registrar el día: estado obligatorio.
 */
export class RegistroAsistenciaDto {
  @ApiProperty({ description: 'Matrícula del alumno en la sección' })
  @IsUUID(undefined, { message: 'matriculaId debe ser un UUID.' })
  matriculaId: string;

  @ApiProperty({ enum: ESTADOS_ASISTENCIA, example: 'PRESENTE' })
  @IsIn(ESTADOS_ASISTENCIA, { message: 'El estado debe ser PRESENTE, TARDANZA o AUSENTE.' })
  estado: EstadoAsistencia;

  @ApiPropertyOptional({
    description: 'Observación opcional; si viene vacía se guarda sin observación',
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
 * @description Asistencia de hoy de todos los alumnos confirmados de la sección.
 */
export class RegistrarAsistenciaDto {
  @ApiProperty({
    description: 'Un registro por cada alumno confirmado de la sección',
    type: () => [RegistroAsistenciaDto],
    maxItems: MAX_ALUMNOS_POR_ENVIO,
  })
  @IsArray({ message: 'registros debe ser una lista.' })
  @ArrayMaxSize(MAX_ALUMNOS_POR_ENVIO, {
    message: `No se pueden enviar más de ${MAX_ALUMNOS_POR_ENVIO} alumnos a la vez.`,
  })
  @SinMatriculasRepetidas({ message: 'No se puede repetir un alumno en la lista.' })
  @ValidateNested({ each: true })
  @Type(() => RegistroAsistenciaDto)
  registros: RegistroAsistenciaDto[];
}
