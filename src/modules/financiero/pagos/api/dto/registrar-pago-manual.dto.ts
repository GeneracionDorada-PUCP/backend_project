import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { MEDIOS_PAGO_MANUAL, type MedioPagoManual } from '../../pagos.constants.js';

/**
 * @description Pago de un cobro registrado por el colegio (en caja, por transferencia o depósito)
 */
export class RegistrarPagoManualDto {
  @ApiProperty({ enum: MEDIOS_PAGO_MANUAL, example: 'EFECTIVO' })
  @IsIn(MEDIOS_PAGO_MANUAL, {
    message: 'Elija el medio de pago: efectivo, transferencia o depósito',
  })
  medioPago: MedioPagoManual;

  @ApiPropertyOptional({
    description: 'Número de operación del banco (transferencia o depósito)',
    example: '00123456',
  })
  @IsOptional()
  @IsString({ message: 'El número de operación debe ser texto' })
  @MaxLength(30, { message: 'El número de operación no debe superar los 30 caracteres' })
  numeroOperacion?: string;
}
