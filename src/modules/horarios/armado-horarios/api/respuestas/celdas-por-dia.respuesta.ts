import { ApiProperty } from '@nestjs/swagger';
import { CeldaMatrizRespuesta } from './celda-matriz.respuesta.js';

/**
 * @description Las cinco celdas de una franja, una por día de lunes a viernes.
 */
export class CeldasPorDiaRespuesta {
  @ApiProperty({ type: () => CeldaMatrizRespuesta })
  LUNES: CeldaMatrizRespuesta;

  @ApiProperty({ type: () => CeldaMatrizRespuesta })
  MARTES: CeldaMatrizRespuesta;

  @ApiProperty({ type: () => CeldaMatrizRespuesta })
  MIERCOLES: CeldaMatrizRespuesta;

  @ApiProperty({ type: () => CeldaMatrizRespuesta })
  JUEVES: CeldaMatrizRespuesta;

  @ApiProperty({ type: () => CeldaMatrizRespuesta })
  VIERNES: CeldaMatrizRespuesta;
}
