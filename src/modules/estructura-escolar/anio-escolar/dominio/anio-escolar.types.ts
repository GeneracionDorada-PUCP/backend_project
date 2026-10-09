import { estado_anio_escolar, modalidad_periodo } from '@prisma/client';

export { estado_anio_escolar, modalidad_periodo };

/**
 * @description Datos requeridos para registrar un nuevo año escolar
 */
export interface DatosRegistroAnioEscolar {
  /** Identificador UUID de la institución educativa */
  institucionId: string;
  /** Identificador UUID de la política de promoción aplicable */
  politicaPromocionId: string;
  /** Año calendario lectivo (entre 2000 y 2100) */
  anio: number;
  /** Fecha de inicio de las actividades escolares */
  fechaInicio: Date | string;
  /** Fecha de finalización del año escolar */
  fechaFin: Date | string;
  /** Estado del año escolar (por defecto POR_ABRIR) */
  activo?: estado_anio_escolar;
  /** Modalidad o división de periodos académicos */
  numPeriodos: modalidad_periodo;
}

/**
 * @description Datos parciales para actualizar un año escolar
 */
export type DatosActualizacionAnioEscolar = Partial<DatosRegistroAnioEscolar>;

/**
 * @description Filtros de consulta para listado de años escolares
 */
export interface FiltroAnioEscolar {
  /** Filtrar por institución educativa */
  institucionId?: string;
  /** Filtrar por año calendario */
  anio?: number;
  /** Filtrar por estado del año escolar */
  activo?: estado_anio_escolar;
}
