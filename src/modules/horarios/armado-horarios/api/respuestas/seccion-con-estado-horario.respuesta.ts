import { ApiProperty } from '@nestjs/swagger';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { SeccionResumenRespuesta } from './seccion-resumen.respuesta.js';

/**
 * @description Sección con el estado de su horario, para elegirla antes de abrir la matriz.
 */
export class SeccionConEstadoHorarioRespuesta {
  @ApiProperty({ description: 'Sección', type: () => SeccionResumenRespuesta })
  seccion: SeccionResumenRespuesta;

  @ApiProperty({
    description:
      'Estado del horario de la sección: BORRADOR, o PUBLICADO cuando está aprobado. Es null si la sección aún no tiene horario',
    enum: EstadoHorario,
    enumName: 'EstadoHorario',
    nullable: true,
  })
  estadoHorario: EstadoHorario | null;
}
