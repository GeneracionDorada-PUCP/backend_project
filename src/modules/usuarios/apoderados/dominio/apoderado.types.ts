import { parentesco } from '@prisma/client';

/**
 * @description Datos requeridos para registrar un apoderado junto con su información personal
 */
export interface DatosRegistroApoderado {
  /** Nombres de la persona */
  nombres: string;
  /** Apellido paterno de la persona */
  apellidoPaterno: string;
  /** Apellido materno de la persona */
  apellidoMaterno?: string;
  /** Documento Nacional de Identidad */
  dni: string;
  /** Fecha de nacimiento */
  fechaNacimiento?: Date;
  /** Género de la persona */
  genero?: string;
  /** Dirección domiciliaria */
  direccion?: string;
  /** Teléfono de contacto */
  telefono?: string;
  /** Correo electrónico de contacto */
  correo?: string;
  /** Identificador de un estudiante a vincular opcionalmente al registrar */
  estudianteId?: string;
  /** Parentesco con el estudiante a vincular */
  parentesco?: parentesco;
  /** Indica si es el apoderado principal del estudiante */
  esPrincipal?: boolean;
}

/**
 * @description Datos parciales para actualizar un apoderado
 */
export type DatosActualizacionApoderado = Partial<DatosRegistroApoderado>;

/**
 * @description Filtros de consulta para listado de apoderados
 */
export interface FiltroApoderado {
  /** Filtrar por estado activo o inactivo (borrado lógico) */
  activo?: boolean;
  /** Búsqueda textual por nombres, apellidos o DNI */
  buscar?: string;
}
