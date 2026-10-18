import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import type { TipoCruce } from '../../dominio/tipos/horario.types.js';

/**
 * @description Conflicto al colocar una clase: una franja que la sección ya tiene ocupada
 * (SECCION) o en la que el docente ya está en otra sección (DOCENTE).
 */
export class CruceRespuesta {
  @ApiProperty({
    description: 'Tipo de cruce',
    enum: ['SECCION', 'DOCENTE'],
    enumName: 'TipoCruce',
  })
  tipo: TipoCruce;

  @ApiProperty({ description: 'Día del cruce', enum: DiaSemana, enumName: 'DiaSemana' })
  dia: DiaSemana;

  @ApiProperty({
    description: 'Franja del cruce (UUID)',
    example: 'b1c2d3e4-f5a6-4b7c-8d9e-0a1b2c3d4e5f',
  })
  franjaId: string;

  @ApiPropertyOptional({
    description: 'Sección donde el docente ya está ocupado (solo en cruces de DOCENTE)',
    example: 'f357c6a2-d7df-439b-b38a-ffe594f5d4ad',
  })
  seccionId?: string;
}
