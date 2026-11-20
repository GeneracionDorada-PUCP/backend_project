/**
 * @description Datos requeridos para registrar una nueva sección escolar
 */
export interface DatosRegistroSeccionGradoAnio {
  /** Nombre o letra identificadora de la sección (ej. "A", "B", "Única") */
  nombre: string;
  /** Capacidad máxima o aforo de estudiantes (debe ser mayor a 0) */
  aforo: number;
  /** Identificador UUID del grado escolar */
  gradoId: string;
  /** Identificador UUID del año escolar */
  anioEscolarId: string;
  /** Identificador UUID del docente asignado como tutor de la sección */
  tutorDocenteId?: string | null;
  /** Identificador legado para compatibilidad */
  docenteTutorId?: string | null;
  /** Identificador UUID del espacio (aula) base de la sección, o null para dejarla sin aula base */
  espacioId?: string | null;
}

/**
 * @description Datos parciales para actualizar una sección existente
 */
export type DatosActualizacionSeccionGradoAnio = Partial<DatosRegistroSeccionGradoAnio>;

/**
 * @description Datos para asignar o desasignar tutor docente a una sección
 */
export interface DatosAsignarTutor {
  /** Identificador UUID del docente tutor o null/undefined para desasignar */
  docenteId?: string | null;
}

/**
 * @description Criterios de filtrado para consulta de secciones
 */
export interface FiltroSeccionGradoAnio {
  /** Identificador UUID del año escolar (obligatorio) */
  anioEscolarId: string;
  /** Identificador UUID del grado escolar (opcional) */
  gradoId?: string;
}

/**
 * @description Filtro para consultar secciones disponibles para tutoría
 */
export interface FiltroSeccionDisponible {
  /** Identificador UUID del año escolar */
  anioEscolarId: string;
}

/**
 * @description Representación de una sección disponible para tutoría
 */
export interface SeccionDisponibleTutoriaResponse {
  id: string;
  nombre: string;
  aforo: number;
  anioEscolarId: string;
  gradoId: string;
  tutorDocenteId: string | null;
  grado: {
    id: string;
    nombre: string;
    nivel?: string | null;
  };
  anioEscolar: {
    id: string;
    anio: number;
  };
}
