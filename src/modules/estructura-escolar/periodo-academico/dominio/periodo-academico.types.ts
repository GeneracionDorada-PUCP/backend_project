import { estado_periodo } from '@prisma/client';

export { estado_periodo };

/**
 * @description Datos requeridos para registrar un periodo académico
 */
export interface DatosRegistroPeriodoAcademico {
  /** Identificador único (UUID) del año escolar asociado */
  anioEscolarId?: string;
  /** Alias en snake_case para compatibilidad */
  anio_escolar_id?: string;
  /** Fecha de inicio del periodo académico */
  fechaInicio: string | Date;
  /** Alias en snake_case para fecha de inicio */
  fecha_inicio?: string | Date;
  /** Fecha de culminación del periodo académico */
  fechaFin: string | Date;
  /** Alias en snake_case para fecha de fin */
  fecha_fin?: string | Date;
  /** Número correlativo de orden del periodo (ej. 1, 2, 3, 4) */
  orden: number;
  /** Estado del periodo académico (ABIERTO o CERRADO) */
  estado?: estado_periodo;
}

/**
 * @description Datos parciales para actualizar un periodo académico
 */
export interface DatosActualizacionPeriodoAcademico {
  anioEscolarId?: string;
  anio_escolar_id?: string;
  fechaInicio?: string | Date;
  fecha_inicio?: string | Date;
  fechaFin?: string | Date;
  fecha_fin?: string | Date;
  orden?: number;
  estado?: estado_periodo;
  fechaCierre?: string | Date | null;
  fecha_cierre?: string | Date | null;
}

/**
 * @description Filtros de consulta para listado de periodos académicos
 */
export interface FiltroPeriodoAcademico {
  /** Filtrar por año escolar */
  anioEscolarId?: string;
  /** Filtrar por estado del periodo */
  estado?: estado_periodo;
}
