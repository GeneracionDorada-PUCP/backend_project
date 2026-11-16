/**
 * @description Datos requeridos para registrar un componente curricular (AC-H22)
 */
export interface DatosRegistroComponenteCurricular {
  /** Nombre del componente curricular, por ejemplo "Robótica" */
  nombre: string;
  /** Código interno único del componente, por ejemplo "ROB-01" */
  codigo: string;
  /** Grados en los que se ofrece el componente. */
  gradoIds: string[];
  /** Área curricular del MINEDU a la que se asocia; es opcional (por ejemplo, Tutoría no tiene área) */
  areaCurricularId?: string | null;
  /** Descripción detallada del componente curricular */
  descripcion?: string | null;
  /** Horas pedagógicas semanales obligatorias (entero mayor a 0) */
  horasSemanas: number;
  /** Año escolar de la configuración que administra el componente. */
  anioEscolarId: string;
}

/**
 * @description Datos parciales para actualizar un componente curricular
 */
export type DatosActualizacionComponenteCurricular = Partial<DatosRegistroComponenteCurricular>;

/**
 * @description Filtros de consulta para el listado de componentes curriculares
 */
export interface FiltroComponenteCurricular {
  /** Identificador del área curricular para filtrar */
  areaCurricularId?: string;
  /** Identificador del grado en el que se aplica el componente */
  gradoId?: string;
  /** Búsqueda textual por nombre, código o descripción */
  buscar?: string;
}
