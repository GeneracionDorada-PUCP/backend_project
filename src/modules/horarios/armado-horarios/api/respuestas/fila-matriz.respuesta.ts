import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CeldasPorDiaRespuesta } from './celdas-por-dia.respuesta.js';
import { FranjaRespuesta } from './franja.respuesta.js';
import { TipoFila } from '../../dominio/modelo/tipo-fila.js';

/**
 * @description Fila de la matriz: una franja con sus celdas por día, o un receso entre franjas.
 * Los campos opcionales dependen del tipo: `franja` y `celdas` en FRANJA; el resto en RECESO.
 */
export class FilaMatrizRespuesta {
  @ApiProperty({ description: 'Tipo de fila', enum: TipoFila, enumName: 'TipoFila' })
  tipo: TipoFila;

  @ApiPropertyOptional({ description: 'Franja (solo en FRANJA)', type: () => FranjaRespuesta })
  franja?: FranjaRespuesta;

  @ApiPropertyOptional({
    description: 'Celdas de la franja por día (solo en FRANJA)',
    type: () => CeldasPorDiaRespuesta,
  })
  celdas?: CeldasPorDiaRespuesta;

  @ApiPropertyOptional({
    description:
      'Número de la hora pedagógica después de la cual ocurre el receso (solo en RECESO)',
    example: 4,
  })
  despuesDeHora?: number;

  @ApiPropertyOptional({
    description: 'Inicio del receso, HH:mm (solo en RECESO)',
    example: '11:00',
  })
  horaInicio?: string;

  @ApiPropertyOptional({ description: 'Fin del receso, HH:mm (solo en RECESO)', example: '11:30' })
  horaFin?: string;

  @ApiPropertyOptional({
    description: 'Duración del receso en minutos (solo en RECESO)',
    example: 30,
  })
  duracionMin?: number;
}
