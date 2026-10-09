/**
 * @description Datos requeridos para registrar un componente curricular
 */
export interface DatosRegistroComponenteCurricular {
  /** Identificador único (UUID) del área curricular a la que pertenece */
  areaCurricularId?: string;
  /** Alias en snake_case para compatibilidad */
  area_curricular_id?: string;
  /** Nombre del componente curricular */
  nombre: string;
  /** Código único o nemónico del componente curricular */
  codigo: string;
  /** Horas pedagógicas semanales (debe ser mayor a 0) */
  horasSemanas?: number;
  /** Alias en snake_case para horas semanales */
  horas_semanas?: number;
  /** Descripción detallada del componente curricular */
  descripcion?: string | null;
}

/**
 * @description Datos parciales para actualizar un componente curricular
 */
export type DatosActualizacionComponenteCurricular = Partial<DatosRegistroComponenteCurricular>;

/**
 * @description Filtros de consulta para listado de componentes curriculares
 */
export interface FiltroComponenteCurricular {
  /** Identificador del área curricular para filtrar */
  areaCurricularId?: string;
  /** Búsqueda textual por nombre, código o descripción */
  buscar?: string;
}
