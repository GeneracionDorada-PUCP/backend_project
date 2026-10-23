import { ApiProperty } from '@nestjs/swagger';
import { MatriculaEntity } from './matricula.entity.js';

/**
 * @description Respuesta de un proceso de matrícula, con avisos no bloqueantes
 */
export class ResultadoMatriculaEntity extends MatriculaEntity {
  @ApiProperty({
    description: 'Avisos del proceso que no impiden la matrícula',
    type: [String],
    example: [
      'El año escolar no tiene cronograma de pensiones; solo se generó la cuota de matrícula',
    ],
  })
  advertencias: string[];
}
