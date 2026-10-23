/**
 * @description Datos requeridos para registrar una asignación de curso (horario + docente + componente curricular)
 */
export interface DatosRegistroAsignacionCurso {
  /** Identificador único (UUID) del horario escolar */
  horarioId?: string;
  /** Alias legado en snake_case para compatibilidad */
  horario_id?: string;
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
 * @description Datos parciales para actualizar una asignación de curso
 */
export type DatosActualizacionAsignacionCurso = Partial<DatosRegistroAsignacionCurso>;

/**
 * @description Filtros de consulta para listado de asignaciones de curso
 */
export interface FiltroAsignacionCurso {
  /** Filtrar por horario */
  horarioId?: string;
  /** Filtrar por docente */
  docenteId?: string;
  /** Filtrar por componente curricular */
  componenteCurricularId?: string;
}
