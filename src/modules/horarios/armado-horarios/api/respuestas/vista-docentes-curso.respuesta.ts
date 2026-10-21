import { ApiProperty } from '@nestjs/swagger';
import { DisponibilidadDocenteRespuesta } from './disponibilidad-docente.respuesta.js';

/**
 * @description Docentes que podrían dictar un curso ya asignado en el horario, con los cruces que
 * tendría cada uno en todas las clases del curso. Sirve para elegir al cambiar el docente.
 */
export class VistaDocentesCursoRespuesta {
  @ApiProperty({
    description: 'Docente que dicta hoy el curso en este horario; null si el curso no tiene clases',
    format: 'uuid',
    nullable: true,
    example: '3f1b6a52-8c0e-4d7a-9b1e-2a6c5d4e7f80',
  })
  docenteActualId: string | null;

  @ApiProperty({
    description:
      'Todos los docentes habilitados para el curso, con sus cruces en las clases del curso; vacío si está libre',
    type: () => [DisponibilidadDocenteRespuesta],
  })
  docentes: readonly DisponibilidadDocenteRespuesta[];
}
