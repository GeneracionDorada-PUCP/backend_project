import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Respuesta al iniciar el pago del derecho de matrícula (AD-H06)
 */
export class SesionPagoEntity {
  @ApiPropertyOptional({ description: 'ID de la sesión en la pasarela', nullable: true })
  sesionId: string | null;

  @ApiPropertyOptional({
    description: 'URL de la pasarela segura a la que se redirige al apoderado',
    nullable: true,
  })
  url: string | null;

  @ApiProperty({ description: 'Monto final a pagar en soles', example: 315 })
  monto: number;

  @ApiProperty({
    description: 'true si la matrícula quedó confirmada sin pago porque el descuento es del 100 %',
  })
  confirmadaSinPago: boolean;
}
