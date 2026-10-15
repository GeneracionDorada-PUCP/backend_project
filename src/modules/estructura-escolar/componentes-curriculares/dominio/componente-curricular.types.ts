/**
 * @description Datos requeridos para registrar un componente curricular (AC-H22)
 */
export interface DatosRegistroComponenteCurricular {
  /** Nombre del componente curricular, por ejemplo "Robótica" */
  nombre: string;
  /** Código interno único del componente, por ejemplo "ROB-01" */
  codigo: string;
  /** Identificadores (UUID) de los grados en los que se aplica; al menos uno */
  gradoIds: string[];
  /** Área curricular del MINEDU a la que se asocia; es opcional (por ejemplo, Tutoría no tiene área) */
  areaCurricularId?: string | null;
  /** Descripción detallada del componente curricular */
  descripcion?: string | null;
  /** Horas pedagógicas semanales (mayor a 0); se puede definir después al armar el horario */
  horasSemanas?: number | null;
}

/**
 * @description Datos parciales para actualizar un componente curricular
 */
export type DatosActualizacionComponenteCurricular =
  Partial<DatosRegistroComponenteCurricular>;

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
