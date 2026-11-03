/**
 * @description Datos necesarios para registrar un docente junto con su persona y especialidades,
 * independientes de la capa HTTP
 */
export interface DatosRegistroDocente {
  /** Nombres de la persona */
  nombres: string;
  /** Apellido paterno de la persona */
  apellidoPaterno: string;
  /** Apellido materno de la persona */
  apellidoMaterno?: string;
  /** Documento Nacional de Identidad */
  dni: string;
  /** Fecha de nacimiento de la persona */
  fechaNacimiento: Date;
  /** Género de la persona */
  genero: string;
  /** Dirección de residencia */
  direccion?: string;
  /** Teléfono de contacto */
  telefono?: string;
  /** Correo electrónico de contacto */
  correo?: string;
  /** Código institucional del docente */
  codigoDocente: string;
  /** Fecha de ingreso a la institución educativa */
  fechaIngreso: Date;
  /** Estado activo del docente */
  activo?: boolean;
  /** Identificadores de los componentes curriculares (especialidades) asignados */
  componentesCurricularesIds: string[];
}

/**
 * @description Datos parciales para actualizar un docente existente
 */
export type DatosActualizacionDocente = Partial<DatosRegistroDocente>;

/**
 * @description Criterios de filtrado del listado de docentes
 */
export interface FiltroDocente {
  /** Estado de actividad del docente */
  activo?: boolean;
  /** Identificador del año escolar para filtrar habilitaciones vigentes */
  anioEscolarId?: string;
  /** Identificador del componente curricular habilitado */
  componenteCurricularId?: string;
}

/**
 * @description Criterios de filtrado de las tutorías de un docente
 */
export interface FiltroTutoriaDocente {
  /** Identificador del año escolar */
  anioEscolarId?: string;
}

/**
 * @description Criterios de filtrado de la carga lectiva de un docente
 */
export interface FiltroAsignacionesDocente {
  /** Identificador del año escolar */
  anioEscolarId?: string;
  /** Identificador del periodo académico */
  periodoAcademicoId?: string;
}
