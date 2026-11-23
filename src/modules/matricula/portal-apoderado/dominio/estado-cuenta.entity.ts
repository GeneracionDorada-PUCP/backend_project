import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { tipo_pago } from '@prisma/client';
import { EstadoProcesoMatricula } from '../../matriculas/dominio/estado-proceso.js';
import type { EstadoCobroVisible } from './reglas-pago.js';

/**
 * @description Cobro del estado de cuenta (derecho de matrícula, pensión o actividad)
 */
export class CobroEntity {
  @ApiProperty({ description: 'ID de la obligación de pago' })
  id: string;

  @ApiProperty({ example: 'Pensión de marzo 2027' })
  concepto: string;

  @ApiProperty({ enum: tipo_pago })
  tipoPago: tipo_pago;

  @ApiPropertyOptional({ nullable: true })
  numeroCuota: number | null;

  @ApiProperty({ example: 650 })
  montoBase: number;

  @ApiProperty({ example: 130 })
  descuento: number;

  @ApiProperty({ example: 0 })
  mora: number;

  @ApiProperty({ example: 520 })
  montoTotal: number;

  @ApiProperty()
  fechaLimitePago: Date;

  @ApiPropertyOptional({ nullable: true })
  fechaPago: Date | null;

  @ApiProperty({ enum: ['PENDIENTE', 'PAGADO', 'VENCIDO', 'NO_PARTICIPANTE'] })
  estado: EstadoCobroVisible;

  @ApiProperty({ description: 'Se puede pagar en línea ahora' })
  pagable: boolean;

  @ApiPropertyOptional({ nullable: true })
  motivoNoPagable: string | null;

  @ApiPropertyOptional({ nullable: true })
  comprobanteId: string | null;
}

/**
 * @description Año escolar con matrícula del estudiante (selector de periodo)
 */
export class PeriodoCuentaEntity {
  @ApiProperty()
  anioEscolarId: string;

  @ApiProperty({ example: 2027 })
  anio: number;
}

/**
 * @description Estado de cuenta de un hijo en un año escolar ("Pagos y pensiones")
 */
export class EstadoCuentaEntity {
  @ApiProperty()
  estudianteId: string;

  @ApiProperty()
  codigoEstudiante: string;

  @ApiProperty()
  nombres: string;

  @ApiProperty()
  apellidoPaterno: string;

  @ApiPropertyOptional({ nullable: true })
  apellidoMaterno: string | null;

  @ApiProperty({ type: [PeriodoCuentaEntity] })
  periodos: PeriodoCuentaEntity[];

  @ApiPropertyOptional({ nullable: true })
  anioEscolarId: string | null;

  @ApiPropertyOptional({ nullable: true, example: 2027 })
  anio: number | null;

  @ApiPropertyOptional({ nullable: true })
  matriculaId: string | null;

  @ApiPropertyOptional({ enum: EstadoProcesoMatricula, nullable: true })
  estadoMatricula: EstadoProcesoMatricula | null;

  @ApiPropertyOptional({ nullable: true })
  grado: string | null;

  @ApiPropertyOptional({ nullable: true })
  seccion: string | null;

  @ApiProperty({ example: 20 })
  porcentajeDescuento: number;

  @ApiPropertyOptional({ nullable: true, description: 'Motivo del descuento' })
  motivoDescuento: string | null;

  @ApiProperty({ type: [CobroEntity] })
  matricula: CobroEntity[];

  @ApiProperty({ type: [CobroEntity] })
  pensiones: CobroEntity[];

  @ApiProperty({ type: [CobroEntity] })
  actividades: CobroEntity[];
}

/**
 * @description Detalle de un cobro antes de pagarlo
 */
export class DetalleCobroEntity extends CobroEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty()
  estudianteId: string;

  @ApiProperty({ example: 'Valeria Fernández López' })
  estudiante: string;

  @ApiPropertyOptional({ nullable: true })
  grado: string | null;

  @ApiPropertyOptional({ nullable: true })
  seccion: string | null;

  @ApiProperty({ example: 20 })
  porcentajeDescuento: number;

  @ApiPropertyOptional({ nullable: true, description: 'Motivo del descuento' })
  motivoDescuento: string | null;

  @ApiProperty({ description: 'Fecha en que se generó el cobro' })
  fechaRegistro: Date;

  @ApiProperty({ description: 'Días que faltan para la fecha límite (negativo si venció)' })
  diasRestantes: number;
}
