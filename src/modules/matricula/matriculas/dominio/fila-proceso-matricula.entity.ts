import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { estado_obligacion, tipo_resultado_promocion } from '@prisma/client';
import { EstadoProcesoMatricula, TipoSolicitudMatricula } from './estado-proceso.js';

/**
 * @description Grado o sección resumidos
 */
export class ReferenciaNombreEntity {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: '4.° de Secundaria' })
  nombre: string;
}

/**
 * @description Orden de pago del derecho de matrícula emitida al aprobar la ficha
 */
export class OrdenPagoEntity {
  @ApiProperty({ description: 'ID de la obligación de pago' })
  obligacionId: string;

  @ApiProperty({ example: 'Derecho de matrícula 2027' })
  concepto: string;

  @ApiProperty({ example: 950 })
  montoBase: number;

  @ApiProperty({ example: 190 })
  descuento: number;

  @ApiProperty({ example: 760 })
  montoTotal: number;

  @ApiProperty()
  fechaLimitePago: Date;

  @ApiProperty({ enum: estado_obligacion })
  estado: estado_obligacion;

  @ApiPropertyOptional({ nullable: true, description: 'Comprobante, si ya se pagó' })
  comprobanteId: string | null;
}

/**
 * @description Situación de un estudiante en el proceso de matrícula de un año escolar. Se usa
 * en el listado del administrador y en el portal del apoderado.
 */
export class FilaProcesoMatriculaEntity {
  @ApiProperty()
  estudianteId: string;

  @ApiProperty({ example: 'EST-2026-74839201' })
  codigoEstudiante: string;

  @ApiProperty({ example: 'Valeria' })
  nombres: string;

  @ApiProperty({ example: 'Fernández' })
  apellidoPaterno: string;

  @ApiPropertyOptional({ nullable: true, example: 'López' })
  apellidoMaterno: string | null;

  @ApiProperty({ example: '74839201' })
  dni: string;

  @ApiProperty({ enum: TipoSolicitudMatricula })
  tipo: TipoSolicitudMatricula;

  @ApiProperty({ enum: EstadoProcesoMatricula })
  estado: EstadoProcesoMatricula;

  @ApiPropertyOptional({ nullable: true, description: 'Matrícula del año; null si no inició' })
  matriculaId: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Fecha en que la familia envió la ficha' })
  fechaEnvio: Date | null;

  @ApiPropertyOptional({ type: ReferenciaNombreEntity, nullable: true })
  gradoDestino: ReferenciaNombreEntity | null;

  @ApiPropertyOptional({ type: ReferenciaNombreEntity, nullable: true })
  seccion: ReferenciaNombreEntity | null;

  @ApiPropertyOptional({ type: ReferenciaNombreEntity, nullable: true })
  gradoActual: ReferenciaNombreEntity | null;

  @ApiPropertyOptional({ nullable: true, example: 'A' })
  seccionActual: string | null;

  @ApiProperty({ example: 20 })
  porcentajeDescuento: number;

  @ApiPropertyOptional({ nullable: true, description: 'Motivo del descuento' })
  motivoDescuento: string | null;

  @ApiProperty({
    description: 'El encargado ya eligió la sección; una sección provisional solo guarda el grado',
  })
  seccionConfirmada: boolean;

  @ApiPropertyOptional({ type: OrdenPagoEntity, nullable: true })
  ordenPago: OrdenPagoEntity | null;

  @ApiPropertyOptional({
    enum: tipo_resultado_promocion,
    nullable: true,
    description: 'Resultado de promoción del año de origen registrado por Académico (AC-H27)',
  })
  resultadoPromocion: tipo_resultado_promocion | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Motivo académico por el que aún no puede continuar al año siguiente',
  })
  bloqueoAcademico: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Fecha de retiro del estudiante' })
  fechaRetiro: Date | null;

  @ApiPropertyOptional({ nullable: true, description: 'Motivo del retiro del estudiante' })
  motivoRetiro: string | null;
}
