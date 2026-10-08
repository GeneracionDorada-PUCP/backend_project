/**
 * @description Roles que puede tener una persona dentro del sistema
 */
export enum TipoPersona {
  DOCENTE = 'docente',
  ESTUDIANTE = 'estudiante',
  APODERADO = 'apoderado',
}

/**
 * @description Criterios de busqueda y filtrado de personas, independientes de la capa HTTP
 */
export interface FiltroPersona {
  /** Termino de busqueda parcial en nombres, apellidos, DNI o codigos de rol */
  buscar?: string;
  /** Rol de la persona a filtrar */
  tipo?: TipoPersona;
  /** Estado activo o inactivo (aplica para docentes y estudiantes) */
  activo?: boolean;
}
