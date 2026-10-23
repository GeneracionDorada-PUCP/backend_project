import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Cuota del cronograma de pensiones del año escolar
 */
export class CuotaCronogramaEntity {
  @ApiProperty({ example: 1 })
  numeroCuota: number;

  @ApiProperty({ example: 'Pensión de marzo' })
  concepto: string;

  @ApiProperty()
  fechaVencimiento: Date;
}
