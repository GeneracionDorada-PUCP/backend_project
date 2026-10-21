import { ApiProperty } from '@nestjs/swagger';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { AdvertenciaRespuesta } from './advertencia.respuesta.js';
import { AvanceCursoRespuesta } from './avance-curso.respuesta.js';
import { DocenteResumenRespuesta } from './docente-resumen.respuesta.js';
import { MatrizRespuesta } from './matriz.respuesta.js';
import { SeccionResumenRespuesta } from './seccion-resumen.respuesta.js';

/**
 * @description Todo lo que la pantalla necesita para mostrar el horario de una sección. Si la
 * sección aún no tiene horario, `existe` es false y el resto de datos del horario viene vacío.
 */
export class VistaHorarioRespuesta {
  @ApiProperty({ description: 'Sección del horario', type: () => SeccionResumenRespuesta })
  seccion: SeccionResumenRespuesta;

  @ApiProperty({ description: 'Indica si la sección ya tiene un horario creado', example: true })
  existe: boolean;

  @ApiProperty({
    description: 'Estado del horario; PUBLICADO equivale a aprobado. Es null si no existe',
    enum: EstadoHorario,
    enumName: 'EstadoHorario',
    nullable: true,
  })
  estado: EstadoHorario | null;

  @ApiProperty({
    description: 'Cuenta que aprobó el horario; null si no está aprobado',
    nullable: true,
    example: null,
  })
  aprobadoPorId: string | null;

  @ApiProperty({
    description: 'Fecha y hora de la aprobación; null si no está aprobado',
    type: String,
    format: 'date-time',
    nullable: true,
    example: null,
  })
  fechaAprobacion: Date | null;

  @ApiProperty({
    description: 'Matriz semanal; null si el horario no existe',
    type: () => MatrizRespuesta,
    nullable: true,
  })
  matriz: MatrizRespuesta | null;

  @ApiProperty({
    description: 'Avance de cada curso del grado frente a sus horas semanales',
    type: () => [AvanceCursoRespuesta],
  })
  cursos: readonly AvanceCursoRespuesta[];

  @ApiProperty({
    description: 'Nombres de los docentes que aparecen en el horario',
    type: () => [DocenteResumenRespuesta],
  })
  docentes: readonly DocenteResumenRespuesta[];

  @ApiProperty({
    description:
      'Cambios de configuración que dejaron el horario desactualizado (docente no disponible, curso fuera del grado, horas modificadas); vacío si todo está al día',
    type: () => [AdvertenciaRespuesta],
  })
  advertencias: readonly AdvertenciaRespuesta[];

  @ApiProperty({
    description:
      'True cuando todos los cursos cumplen exactamente sus horas; solo entonces se puede aprobar',
    example: false,
  })
  completo: boolean;
}
