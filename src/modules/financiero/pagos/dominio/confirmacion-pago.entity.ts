import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ComprobantePagoEntity } from './comprobante-pago.entity.js';

/**
 * @description Resultado de confirmar una sesión de pago al volver de la pasarela
 */
export class ConfirmacionPagoEntity {
  @ApiProperty({ description: 'true si la pasarela confirmó el pago' })
  pagado: boolean;

  @ApiProperty({ description: 'Matrícula a la que corresponde el pago' })
  matriculaId: string;

  @ApiPropertyOptional({ description: 'Cobro pagado', nullable: true })
  obligacionId: string | null;

  @ApiPropertyOptional({ type: ComprobantePagoEntity, nullable: true })
  comprobante: ComprobantePagoEntity | null;
}
