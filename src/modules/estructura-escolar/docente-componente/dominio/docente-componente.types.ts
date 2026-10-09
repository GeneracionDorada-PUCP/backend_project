/**
 * @description Datos requeridos para asociar un docente con un componente curricular
 */
export interface DatosRegistroDocenteComponente {
  /** Identificador único (UUID) del docente */
  docenteId?: string;
  /** Alias legado en snake_case para compatibilidad */
  docente_id?: string;
  /** Identificador único (UUID) del componente curricular */
  componenteCurricularId?: string;
  /** Alias legado en snake_case para compatibilidad */
  componente_curricular_id?: string;
}

/**
 * @description Datos parciales para actualizar la relación docente-componente
 */
export type DatosActualizacionDocenteComponente = Partial<DatosRegistroDocenteComponente>;

/**
 * @description Filtros de consulta para listado de asociaciones docente-componente
 */
export interface FiltroDocenteComponente {
  /** Filtrar por docente */
  docenteId?: string;
  /** Filtrar por componente curricular */
  componenteCurricularId?: string;
}
