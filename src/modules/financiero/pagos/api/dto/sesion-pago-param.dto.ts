import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

/**
 * @description Identificador de la sesión de pago devuelto por la pasarela
 */
export class SesionPagoParamDto {
  @ApiProperty({ example: 'cs_test_a1B2c3D4' })
  @Matches(/^cs_[A-Za-z0-9_]{6,250}$/, { message: 'El identificador de la sesión no es válido' })
  sesionId: string;
}
