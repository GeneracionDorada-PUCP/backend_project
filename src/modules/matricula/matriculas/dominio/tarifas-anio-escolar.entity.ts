import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { estado_anio_escolar } from '@prisma/client';
import { CuotaCronogramaEntity } from './cuota-cronograma.entity.js';

/**
 * @description Tarifas institucionales vigentes de un año escolar (configuración de CF-H05)
 */
export class TarifasAnioEscolarEntity {
  @ApiProperty({ description: 'ID del año escolar (UUID)' })
  anioEscolarId: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty({ enum: estado_anio_escolar })
  estado: estado_anio_escolar;

  @ApiProperty({ description: 'Indica si el año ya tiene montos configurados' })
  configurado: boolean;

  @ApiPropertyOptional({ description: 'Derecho de matrícula', nullable: true, example: 350 })
  montoMatricula: number | null;

  @ApiPropertyOptional({ description: 'Pensión mensual', nullable: true, example: 450 })
  montoPension: number | null;

  @ApiPropertyOptional({ description: 'Número de pensiones', nullable: true, example: 10 })
  numeroPensiones: number | null;

  @ApiProperty({ type: [CuotaCronogramaEntity] })
  cronograma: CuotaCronogramaEntity[];
}
