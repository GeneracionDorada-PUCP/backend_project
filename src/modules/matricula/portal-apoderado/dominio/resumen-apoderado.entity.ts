import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoProcesoMatricula } from '../../matriculas/dominio/estado-proceso.js';

/**
 * @description Próximo pago que el apoderado puede realizar
 */
export class ProximoPagoEntity {
  @ApiProperty()
  obligacionId: string;

  @ApiProperty({ example: 'Pensión de noviembre 2026' })
  concepto: string;

  @ApiProperty()
  fechaLimitePago: Date;

  @ApiProperty({ example: 420 })
  monto: number;
}

/**
 * @description Resumen de un hijo en el panel principal del apoderado (AD-H07)
 */
export class ResumenHijoEntity {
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

  @ApiPropertyOptional({ nullable: true, description: 'Año del periodo mostrado' })
  anio: number | null;

  @ApiPropertyOptional({ nullable: true })
  anioEscolarId: string | null;

  @ApiPropertyOptional({ nullable: true })
  grado: string | null;

  @ApiPropertyOptional({ nullable: true })
  seccion: string | null;

  @ApiPropertyOptional({ nullable: true })
  tutor: string | null;

  @ApiPropertyOptional({ enum: EstadoProcesoMatricula, nullable: true })
  estadoMatricula: EstadoProcesoMatricula | null;

  @ApiPropertyOptional({ nullable: true, description: 'Año del próximo proceso de matrícula' })
  anioSiguiente: number | null;

  @ApiPropertyOptional({ enum: EstadoProcesoMatricula, nullable: true })
  estadoMatriculaSiguiente: EstadoProcesoMatricula | null;

  @ApiProperty()
  cantidadPendientes: number;

  @ApiProperty()
  montoPendiente: number;

  @ApiProperty()
  cantidadVencidas: number;

  @ApiProperty()
  montoVencido: number;

  @ApiProperty()
  actividadesPendientes: number;

  @ApiPropertyOptional({ type: ProximoPagoEntity, nullable: true })
  proximoPago: ProximoPagoEntity | null;
}

/**
 * @description Panel principal del apoderado: periodo activo y resumen de cada hijo (AD-H07)
 */
export class ResumenApoderadoEntity {
  @ApiPropertyOptional({ nullable: true, description: 'Año escolar activo' })
  anioActivo: number | null;

  @ApiProperty({ type: [ResumenHijoEntity] })
  hijos: ResumenHijoEntity[];
}
