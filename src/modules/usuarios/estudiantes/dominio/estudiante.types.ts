import { parentesco } from '@prisma/client';

/**
 * @description Datos requeridos para registrar un estudiante con su persona y apoderado asociado
 */
export interface DatosRegistroEstudiante {
  /** Código único institucional del estudiante */
  codigoEstudiante: string;
  /** Identificador único del apoderado si se asigna al momento de registro */
  apoderadoId?: string;
  /** Parentesco con el apoderado (por defecto TUTOR_LEGAL) */
  parentesco?: parentesco;
  /** Indica si este apoderado es el principal (por defecto true) */
  esPrincipal?: boolean;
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
}

/**
 * @description Datos parciales para actualizar un estudiante
 */
export type DatosActualizacionEstudiante = Partial<DatosRegistroEstudiante>;

/**
 * @description Filtros de consulta para listado de estudiantes
 */
export interface FiltroEstudiante {
  /** Filtrar por estado activo o inactivo (borrado lógico) */
  activo?: boolean;
  /** Búsqueda textual por nombres, apellidos, DNI o código */
  buscar?: string;
}
