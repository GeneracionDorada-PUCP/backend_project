import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsMilitaryTime,
  IsNotEmpty,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_DURACION_HORA_MIN,
  MAX_HORAS_PEDAGOGICAS,
} from '../../dominio/modelo/configuracion-horario.constants.js';
import { RecesoHorarioDto } from './receso-horario.dto.js';

/**
 * @description Datos para definir la jornada escolar de un año: cuándo empieza, cuánto dura cada
 * hora pedagógica, cuántas hay y dónde ocurren los recesos.
 */
export class GuardarConfiguracionHorarioDto {
  @ApiProperty({ description: 'Hora de inicio de la jornada, HH:mm', example: '08:00' })
  @IsNotEmpty({ message: 'La hora de inicio es obligatoria.' })
  @IsMilitaryTime({ message: 'La hora de inicio debe tener el formato HH:mm.' })
  horaInicio: string;

  @ApiProperty({
    description: 'Duración de cada hora pedagógica, en minutos',
    minimum: 1,
    maximum: MAX_DURACION_HORA_MIN,
    example: 45,
  })
  @Type(() => Number)
  @IsInt({ message: 'La duración de la hora pedagógica debe ser un número entero.' })
  @Min(1, { message: 'La duración de la hora pedagógica debe ser mayor que 0 minutos.' })
  @Max(MAX_DURACION_HORA_MIN, {
    message: `La duración de la hora pedagógica no puede superar los ${MAX_DURACION_HORA_MIN} minutos.`,
  })
  duracionHoraMin: number;

  @ApiProperty({
    description: 'Cantidad de horas pedagógicas de la jornada',
    minimum: 1,
    maximum: MAX_HORAS_PEDAGOGICAS,
    example: 8,
  })
  @Type(() => Number)
  @IsInt({ message: 'La cantidad de horas pedagógicas debe ser un número entero.' })
  @Min(1, { message: 'La cantidad de horas pedagógicas debe ser mayor que 0.' })
  @Max(MAX_HORAS_PEDAGOGICAS, {
    message: `La cantidad de horas pedagógicas no puede superar ${MAX_HORAS_PEDAGOGICAS}.`,
  })
  cantidadHoras: number;

  @ApiProperty({
    description: 'Recesos de la jornada; puede ser una lista vacía',
    type: () => [RecesoHorarioDto],
  })
  @IsArray({ message: 'recesos debe ser una lista.' })
  @ArrayMaxSize(MAX_HORAS_PEDAGOGICAS - 1, {
    message: `No puede haber más de ${MAX_HORAS_PEDAGOGICAS - 1} recesos.`,
  })
  @ValidateNested({ each: true })
  @Type(() => RecesoHorarioDto)
  recesos: RecesoHorarioDto[];
}
