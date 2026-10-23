import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  estado_obligacion,
  obligacion_pago as PrismaObligacionPago,
  tipo_pago,
} from '@prisma/client';

/**
 * @description Compromiso de pago generado por la matrícula (derecho de matrícula o pensión)
 */
export class ObligacionPagoResumenEntity {
  @ApiProperty({ description: 'ID de la obligación de pago (UUID)' })
  id: string;

  @ApiProperty({ description: 'Concepto del cobro', example: 'Derecho de matrícula 2027' })
  concepto: string;

  @ApiProperty({ description: 'Tipo de cobro', enum: tipo_pago })
  tipoPago: tipo_pago;

  @ApiPropertyOptional({ description: 'Número de cuota (solo pensiones)', nullable: true })
  numeroCuota: number | null;

  @ApiProperty({ description: 'Monto base según la tarifa institucional', example: 350 })
  montoBase: number;

  @ApiProperty({ description: 'Descuento aplicado en soles', example: 35 })
  descuentoAplicado: number;

  @ApiProperty({ description: 'Mora calculada en soles', example: 0 })
  moraCalculada: number;

  @ApiProperty({ description: 'Monto total a pagar', example: 315 })
  montoTotal: number;

  @ApiProperty({ description: 'Fecha límite de pago' })
  fechaLimitePago: Date;

  @ApiProperty({ description: 'Estado de la obligación', enum: estado_obligacion })
  estado: estado_obligacion;

  constructor(partial?: Partial<ObligacionPagoResumenEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro de Prisma a la entidad de salida
   */
  static fromPrisma(registro: PrismaObligacionPago): ObligacionPagoResumenEntity {
    return new ObligacionPagoResumenEntity({
      id: registro.id,
      concepto: registro.concepto,
      tipoPago: registro.tipo_pago,
      numeroCuota: registro.numero_cuota,
      montoBase: Number(registro.monto_base),
      descuentoAplicado: Number(registro.descuento_aplicado),
      moraCalculada: Number(registro.mora_calculada),
      montoTotal: Number(registro.monto_total),
      fechaLimitePago: registro.fecha_limite_pago,
      estado: registro.estado_obligacion,
    });
  }
}
