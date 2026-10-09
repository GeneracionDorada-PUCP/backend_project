/**
 * @description Datos requeridos para registrar un grado escolar
 */
export interface DatosRegistroGrado {
  /** Nombre del grado escolar (ej. 1° de Primaria) */
  nombre: string;
  /** Edad mínima recomendada para el grado en años cumplidos */
  edadInferior: number;
  /** Edad máxima recomendada para el grado en años cumplidos */
  edadSuperior: number;
  /** Indica si el grado está vigente para asignaciones escolares */
  vigente?: boolean;
}

/**
 * @description Datos parciales para actualizar un grado escolar
 */
export type DatosActualizacionGrado = Partial<DatosRegistroGrado>;

/**
 * @description Filtros de consulta para listado de grados
 */
export interface FiltroGrado {
  /** Identificador UUID del año escolar para incluir secciones asociadas */
  anioEscolarId?: string;
  /** Filtrar por estado de vigencia del grado */
  vigente?: boolean;
  /** Búsqueda textual por nombre del grado */
  buscar?: string;
}
