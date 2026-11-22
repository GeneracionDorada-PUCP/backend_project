import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { tipo_pago } from '@prisma/client';
import type { EstadoReporte } from './reporte-pagos.js';

/**
 * @description Año escolar que se puede consultar en las pantallas financieras
 */
export class AnioFinancieroEntity {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 2026 })
  anio: number;

  @ApiProperty({ enum: ['POR_ABRIR', 'ACTIVO', 'CERRADO'] })
  estado: string;
}

/**
 * @description Totales de un conjunto de obligaciones
 */
export class TotalesReporteEntity {
  @ApiProperty()
  cantidad: number;

  @ApiProperty({ description: 'Pagado + pendiente + vencido (sin no participantes)' })
  montoEmitido: number;

  @ApiProperty()
  montoRecaudado: number;

  @ApiProperty({ description: 'Pendiente dentro del plazo' })
  montoPendiente: number;

  @ApiProperty({ description: 'Vencido, incluye la mora' })
  montoVencido: number;

  @ApiProperty()
  moraTotal: number;

  @ApiProperty()
  cantidadPagadas: number;

  @ApiProperty()
  cantidadPendientes: number;

  @ApiProperty()
  cantidadVencidas: number;

  @ApiProperty()
  cantidadNoParticipantes: number;
}

/**
 * @description Totales de un tipo de cobro (matrícula, pensiones o actividades)
 */
export class TotalesPorTipoEntity extends TotalesReporteEntity {
  @ApiProperty({ enum: tipo_pago })
  tipoPago: tipo_pago;
}

/**
 * @description Situación financiera de un estudiante en el reporte
 */
export class FilaReporteEstudianteEntity extends TotalesReporteEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty()
  estudianteId: string;

  @ApiProperty()
  codigoEstudiante: string;

  @ApiProperty({ example: 'Ramos Torres, Lucía' })
  estudiante: string;

  @ApiProperty()
  grado: string;

  @ApiProperty()
  seccion: string;

  @ApiProperty({ enum: ['AL_DIA', 'POR_PAGAR', 'CON_DEUDA_VENCIDA'] })
  situacion: 'AL_DIA' | 'POR_PAGAR' | 'CON_DEUDA_VENCIDA';
}

/**
 * @description Reporte de pagos de pensiones y actividades (AD-H12)
 */
export class ReportePagosEntity {
  @ApiProperty()
  anioEscolarId: string;

  @ApiProperty()
  anio: number;

  @ApiProperty({ description: 'Fecha a la que se calculan los vencimientos y la mora' })
  fechaCorte: Date;

  @ApiProperty({ type: TotalesReporteEntity })
  resumen: TotalesReporteEntity;

  @ApiProperty({ type: [TotalesPorTipoEntity] })
  porTipo: TotalesPorTipoEntity[];

  @ApiProperty({ type: [FilaReporteEstudianteEntity] })
  estudiantes: FilaReporteEstudianteEntity[];
}

/**
 * @description Obligación de pago en el detalle financiero de un estudiante
 */
export class ObligacionReporteEntity {
  @ApiProperty()
  id: string;

  @ApiProperty()
  concepto: string;

  @ApiProperty({ enum: tipo_pago })
  tipoPago: tipo_pago;

  @ApiPropertyOptional({ nullable: true })
  numeroCuota: number | null;

  @ApiProperty()
  fechaLimitePago: Date;

  @ApiProperty()
  montoBase: number;

  @ApiProperty()
  descuento: number;

  @ApiProperty()
  mora: number;

  @ApiProperty()
  montoTotal: number;

  @ApiProperty({ enum: ['PAGADO', 'PENDIENTE', 'VENCIDO', 'NO_PARTICIPANTE'] })
  estado: EstadoReporte;

  @ApiPropertyOptional({ nullable: true })
  fechaPago: Date | null;

  @ApiPropertyOptional({ nullable: true })
  codigoOperacion: string | null;

  @ApiPropertyOptional({ nullable: true })
  comprobanteId: string | null;
}

/**
 * @description Detalle financiero de un estudiante en un año escolar
 */
export class DetalleFinancieroEstudianteEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty()
  anio: number;

  @ApiProperty()
  estudianteId: string;

  @ApiProperty()
  codigoEstudiante: string;

  @ApiProperty()
  estudiante: string;

  @ApiProperty()
  dni: string;

  @ApiProperty()
  grado: string;

  @ApiProperty()
  seccion: string;

  @ApiProperty()
  porcentajeDescuento: number;

  @ApiPropertyOptional({ nullable: true })
  apoderado: string | null;

  @ApiPropertyOptional({ nullable: true })
  correoApoderado: string | null;

  @ApiPropertyOptional({ nullable: true })
  telefonoApoderado: string | null;

  @ApiProperty({ type: TotalesReporteEntity })
  totales: TotalesReporteEntity;

  @ApiProperty({ type: [ObligacionReporteEntity] })
  obligaciones: ObligacionReporteEntity[];
}
