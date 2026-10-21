import { ApiProperty } from '@nestjs/swagger';
import type { MotivoBloqueoJornada } from '../../dominio/tipos/jornada-configurada.types.js';
import { FranjaJornadaRespuesta } from './franja-jornada.respuesta.js';
import { RecesoJornadaRespuesta } from './receso-jornada.respuesta.js';

/**
 * @description Jornada escolar de un año: sus parámetros, recesos y franjas generadas, y si todavía
 * se puede modificar.
 */
export class ConfiguracionHorarioRespuesta {
  @ApiProperty({
    description: 'Identificador del año escolar (UUID)',
    format: 'uuid',
    example: '9d2c4f10-3b7a-4e58-a1c6-0f8e7d6b5a49',
  })
  anioEscolarId: string;

  @ApiProperty({ description: 'Año escolar', example: 2027 })
  anio: number;

  @ApiProperty({ description: 'Hora de inicio de la jornada, HH:mm', example: '08:00' })
  horaInicio: string;

  @ApiProperty({ description: 'Duración de cada hora pedagógica, en minutos', example: 45 })
  duracionHoraMin: number;

  @ApiProperty({ description: 'Cantidad de horas pedagógicas', example: 8 })
  cantidadHoras: number;

  @ApiProperty({ type: () => [RecesoJornadaRespuesta] })
  recesos: RecesoJornadaRespuesta[];

  @ApiProperty({ description: 'Franjas generadas, en orden', type: () => [FranjaJornadaRespuesta] })
  franjas: FranjaJornadaRespuesta[];

  @ApiProperty({
    description: 'Hora en que termina la última hora pedagógica, HH:mm',
    example: '14:30',
  })
  horaFin: string;

  @ApiProperty({ description: 'Indica si la jornada todavía se puede modificar', example: true })
  editable: boolean;

  @ApiProperty({
    description:
      'Motivo por el que no se puede modificar: ANIO_CERRADO o CLASES_INICIADAS. Es nulo si es editable',
    enum: ['ANIO_CERRADO', 'CLASES_INICIADAS'],
    nullable: true,
    example: null,
  })
  motivoBloqueo: MotivoBloqueoJornada | null;

  @ApiProperty({
    description: 'Fecha de inicio de clases del año, AAAA-MM-DD',
    example: '2027-03-15',
  })
  fechaInicioClases: string;

  @ApiProperty({
    description: 'Cantidad de horarios de secciones que ya usan esta jornada',
    example: 0,
  })
  horariosArmados: number;
}
