import { ApiProperty } from '@nestjs/swagger';
import { CruceRespuesta } from './cruce.respuesta.js';
import { DisponibilidadDocenteRespuesta } from './disponibilidad-docente.respuesta.js';

/**
 * @description Disponibilidad para colocar un curso en unas franjas: los cruces de la sección y,
 * por cada docente habilitado, los suyos. Si el curso ya tiene docente en el horario, solo se
 * ofrece ese.
 */
export class VistaDisponibilidadRespuesta {
  @ApiProperty({
    description:
      'Docente que ya dicta el curso en este horario; null si el curso aún no tiene clases (o se quedó sin ellas)',
    nullable: true,
    example: null,
  })
  docenteFijoId: string | null;

  @ApiProperty({
    description: 'Franjas que la sección ya tiene ocupadas; vacío si están libres',
    type: () => [CruceRespuesta],
  })
  crucesSeccion: readonly CruceRespuesta[];

  @ApiProperty({
    description: 'Docentes habilitados con sus cruces en esas franjas',
    type: () => [DisponibilidadDocenteRespuesta],
  })
  docentes: readonly DisponibilidadDocenteRespuesta[];
}
