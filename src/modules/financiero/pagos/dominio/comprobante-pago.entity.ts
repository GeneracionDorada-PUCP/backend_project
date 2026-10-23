import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { tipo_comprobante, tipo_pago } from '@prisma/client';

/**
 * @description Comprobante digital de un pago en línea (AD-H06 criterio 2)
 */
export class ComprobantePagoEntity {
  @ApiProperty({ description: 'ID del comprobante (UUID)' })
  id: string;

  @ApiProperty({ example: 'B001-00000001' })
  numeroComprobante: string;

  @ApiProperty({ enum: tipo_comprobante })
  tipoComprobante: tipo_comprobante;

  @ApiProperty()
  fechaEmision: Date;

  @ApiPropertyOptional({ nullable: true })
  correoNotificado: string | null;

  @ApiProperty({ description: 'Cobro pagado (UUID)' })
  obligacionId: string;

  @ApiProperty({ enum: tipo_pago })
  tipoPago: tipo_pago;

  @ApiProperty({ example: 'Derecho de matrícula 2027' })
  concepto: string;

  @ApiProperty({ description: 'Porcentaje de descuento del estudiante', example: 20 })
  porcentajeDescuento: number;

  @ApiProperty({ example: 350 })
  montoBase: number;

  @ApiProperty({ example: 35 })
  descuento: number;

  @ApiProperty({ example: 315 })
  montoPagado: number;

  @ApiProperty({ description: 'Código de operación de la pasarela' })
  codigoOperacion: string;

  @ApiProperty()
  fechaPago: Date;

  @ApiPropertyOptional({ nullable: true, example: '4242' })
  tarjetaUltimosDigitos: string | null;

  @ApiPropertyOptional({ nullable: true })
  titularTarjeta: string | null;

  @ApiProperty()
  matriculaId: string;

  @ApiProperty({ example: 'CONFIRMADA' })
  estadoMatricula: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty()
  estudiante: string;

  @ApiProperty()
  codigoEstudiante: string;

  @ApiPropertyOptional({ nullable: true })
  grado: string | null;

  @ApiPropertyOptional({ nullable: true })
  seccion: string | null;

  @ApiProperty()
  institucion: string;

  @ApiProperty()
  codigoModular: string;

  @ApiPropertyOptional({ nullable: true })
  direccionInstitucion: string | null;
}
