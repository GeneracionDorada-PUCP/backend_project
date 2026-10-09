/**
 * @description Datos requeridos para asociar un componente curricular con un grado escolar
 */
export interface DatosRegistroComponenteGrado {
  /** Identificador único (UUID) del componente curricular */
  componenteCurricularId: string;
  /** Identificador único (UUID) del grado escolar */
  gradoId: string;
}

/**
 * @description Datos parciales para actualizar la relación componente-grado
 */
export type DatosActualizacionComponenteGrado = Partial<DatosRegistroComponenteGrado>;

/**
 * @description Filtros de consulta para listado de asociaciones componente-grado
 */
export interface FiltroComponenteGrado {
  /** Filtrar por componente curricular */
  componenteCurricularId?: string;
  /** Filtrar por grado escolar */
  gradoId?: string;
}
