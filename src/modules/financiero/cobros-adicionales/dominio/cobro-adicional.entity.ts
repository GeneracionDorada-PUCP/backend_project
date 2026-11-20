import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { EstadoAlumnoCobro } from './cobro-adicional.js';

/**
 * @description Sección a la que se asignó un cobro adicional
 */
export class SeccionCobroEntity {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'A' })
  nombre: string;

  @ApiProperty({ example: '1.º de secundaria' })
  grado: string;
}

/**
 * @description Cobro adicional (actividad) con sus totales para el listado (AD-H11)
 */
export class CobroAdicionalEntity {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Paseo de integración' })
  nombre: string;

  @ApiPropertyOptional({ nullable: true })
  descripcion: string | null;

  @ApiProperty({ example: 35.5 })
  monto: number;

  @ApiProperty()
  fechaInicioPago: Date;

  @ApiProperty()
  fechaLimitePago: Date;

  @ApiProperty()
  fechaCreacion: Date;

  @ApiProperty({ enum: ['VIGENTE', 'CERRADO'], description: 'CERRADO cuando venció el plazo' })
  estado: 'VIGENTE' | 'CERRADO';

  @ApiProperty({ type: [SeccionCobroEntity] })
  secciones: SeccionCobroEntity[];

  @ApiProperty()
  totalAlumnos: number;

  @ApiProperty()
  pagados: number;

  @ApiProperty()
  pendientes: number;

  @ApiProperty()
  noParticipantes: number;

  @ApiProperty()
  montoRecaudado: number;

  @ApiProperty()
  montoPorCobrar: number;
}

/**
 * @description Alumno asignado a un cobro adicional, con su situación de pago
 */
export class AlumnoCobroEntity {
  @ApiProperty()
  obligacionId: string;

  @ApiProperty()
  matriculaId: string;

  @ApiProperty()
  estudianteId: string;

  @ApiProperty({ example: 'EST-2026-71000011' })
  codigoEstudiante: string;

  @ApiProperty({ example: 'Ramos Torres, Lucía' })
  estudiante: string;

  @ApiProperty({ example: '1.º de secundaria' })
  grado: string;

  @ApiProperty({ example: 'A' })
  seccion: string;

  @ApiProperty({ enum: ['PAGADO', 'PENDIENTE', 'NO_PARTICIPANTE'] })
  estado: EstadoAlumnoCobro;

  @ApiProperty()
  monto: number;

  @ApiPropertyOptional({ nullable: true })
  fechaPago: Date | null;

  @ApiPropertyOptional({ nullable: true })
  comprobanteId: string | null;
}

/**
 * @description Detalle de un cobro adicional: quiénes pagaron y quiénes no
 */
export class DetalleCobroAdicionalEntity extends CobroAdicionalEntity {
  @ApiProperty({ type: [AlumnoCobroEntity] })
  alumnos: AlumnoCobroEntity[];
}

/**
 * @description Alumno que puede recibir un cobro adicional (matrícula confirmada en la sección)
 */
export class CandidatoCobroEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty()
  codigoEstudiante: string;

  @ApiProperty({ example: 'Ramos Torres, Lucía' })
  estudiante: string;

  @ApiProperty()
  seccionId: string;

  @ApiProperty({ example: 'A' })
  seccion: string;

  @ApiProperty({ example: '1.º de secundaria' })
  grado: string;
}
