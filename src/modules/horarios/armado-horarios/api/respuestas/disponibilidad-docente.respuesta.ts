import { ApiProperty } from '@nestjs/swagger';
import { CruceRespuesta } from './cruce.respuesta.js';
import { DocenteResumenRespuesta } from './docente-resumen.respuesta.js';

/**
 * @description Un docente habilitado y los cruces que tendría en las franjas consultadas.
 */
export class DisponibilidadDocenteRespuesta {
  @ApiProperty({
    description: 'Docente habilitado para el curso',
    type: () => DocenteResumenRespuesta,
  })
  docente: DocenteResumenRespuesta;

  @ApiProperty({
    description: 'Cruces del docente en esas franjas; vacío si está libre',
    type: () => [CruceRespuesta],
  })
  cruces: readonly CruceRespuesta[];
}
