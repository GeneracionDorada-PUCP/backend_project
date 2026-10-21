import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import {
  MAX_DURACION_RECESO_MIN,
  MAX_HORAS_PEDAGOGICAS,
} from '../../dominio/modelo/configuracion-horario.constants.js';

/**
 * @description Receso de la jornada: la pausa que ocurre después de una hora pedagógica.
 */
export class RecesoHorarioDto {
  @ApiProperty({
    description: 'Número de la hora pedagógica después de la cual ocurre el receso',
    minimum: 1,
    maximum: MAX_HORAS_PEDAGOGICAS - 1,
    example: 4,
  })
  @Type(() => Number)
  @IsInt({ message: 'despuesDeHora debe ser un número entero' })
  @Min(1, { message: 'despuesDeHora debe ser al menos 1' })
  @Max(MAX_HORAS_PEDAGOGICAS - 1, {
    message: `despuesDeHora no puede superar ${MAX_HORAS_PEDAGOGICAS - 1}`,
  })
  despuesDeHora: number;

  @ApiProperty({
    description: 'Duración del receso en minutos',
    minimum: 1,
    maximum: MAX_DURACION_RECESO_MIN,
    example: 30,
  })
  @Type(() => Number)
  @IsInt({ message: 'duracionMin debe ser un número entero' })
  @Min(1, { message: 'La duración del receso debe ser mayor que 0 minutos.' })
  @Max(MAX_DURACION_RECESO_MIN, {
    message: `La duración del receso no puede superar los ${MAX_DURACION_RECESO_MIN} minutos.`,
  })
  duracionMin: number;
}
