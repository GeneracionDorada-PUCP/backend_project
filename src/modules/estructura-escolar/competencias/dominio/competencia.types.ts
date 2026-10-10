/**
 * @description Datos requeridos para registrar una competencia curricular
 */
export interface DatosRegistroCompetencia {
  /** Identificador único (UUID) del área curricular a la que pertenece */
  areaCurricularId?: string;
  /** Alias en snake_case para compatibilidad */
  area_curricular_id?: string;
  /** Nombre de la competencia */
  nombre: string;
  /** Descripción detallada de la competencia */
  descripcion?: string | null;
  /** Ciclo educativo al que aplica (ej. "VI", "VII") */
  ciclo: string;
}

/**
 * @description Datos parciales para actualizar una competencia curricular
 */
export type DatosActualizacionCompetencia = Partial<DatosRegistroCompetencia>;

/**
 * @description Filtros de consulta para listado de competencias curriculares
 */
export interface FiltroCompetencia {
  /** Identificador del área curricular para filtrar */
  areaCurricularId?: string;
  /** Ciclo formativo para filtrar */
  ciclo?: string;
  /** Búsqueda textual por nombre o descripción */
  buscar?: string;
}
