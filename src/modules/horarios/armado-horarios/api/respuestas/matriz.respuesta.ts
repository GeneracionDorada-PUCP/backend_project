import { ApiProperty } from '@nestjs/swagger';
import { FilaMatrizRespuesta } from './fila-matriz.respuesta.js';

/**
 * @description Matriz semanal del horario, con una fila por franja y una por receso, en orden.
 */
export class MatrizRespuesta {
  @ApiProperty({
    description: 'Filas en el orden en que se muestran en pantalla',
    type: () => [FilaMatrizRespuesta],
  })
  filas: readonly FilaMatrizRespuesta[];
}
