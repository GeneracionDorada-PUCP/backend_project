/**
 * @description Datos requeridos para registrar un área curricular
 */
export interface DatosRegistroAreaCurricular {
  /** Nombre del área curricular (ej. Matemática, Comunicación) */
  nombre: string;
  /** Descripción del área curricular */
  descripcion?: string | null;
  /** Indica si el área curricular se encuentra vigente */
  vigencia?: boolean;
}

/**
 * @description Datos parciales para actualizar un área curricular
 */
export type DatosActualizacionAreaCurricular = Partial<DatosRegistroAreaCurricular>;

/**
 * @description Filtros de consulta para listado de áreas curriculares
 */
export interface FiltroAreaCurricular {
  /** Búsqueda textual por nombre o descripción */
  buscar?: string;
  /** Filtrar por estado de vigencia del área curricular */
  vigencia?: boolean;
}
