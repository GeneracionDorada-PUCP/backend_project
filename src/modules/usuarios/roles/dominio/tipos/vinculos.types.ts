import type { parentesco } from '@prisma/client';

/** Parentesco entre un apoderado y un estudiante; son los valores del enum de la base. */
export type Parentesco = parentesco;

/** Datos de una persona que se crea dentro de un vínculo; la fecha de nacimiento ya viene como fecha. */
export interface DatosPersonaHija {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  dni: string;
  fechaNacimiento: Date;
  genero?: string;
  telefono?: string;
  correo?: string;
}

/** Apoderado que se crea junto con el estudiante: lleva correo de acceso porque recibe cuenta. */
export interface ApoderadoNuevo extends DatosPersonaHija {
  correoAcceso: string;
}

/** Estudiante que se crea junto con su apoderado: el género es obligatorio y no lleva cuenta. */
export interface EstudianteNuevo extends DatosPersonaHija {
  genero: string;
}

/** Un apoderado del estudiante: existente (`apoderadoId`) o nuevo (`nuevo`), con su parentesco y si es el principal. */
export interface VinculoConApoderado {
  apoderadoId?: string;
  nuevo?: ApoderadoNuevo;
  parentesco: Parentesco;
  esPrincipal: boolean;
}

/** Un estudiante a cargo del apoderado: existente (`estudianteId`) o nuevo (`nuevo`). */
export interface VinculoConEstudiante {
  estudianteId?: string;
  nuevo?: EstudianteNuevo;
  parentesco: Parentesco;
  esPrincipal: boolean;
}

/** Resultado de la búsqueda de un apoderado vigente. */
export interface ApoderadoEncontrado {
  apoderadoId: string;
  nombreCompleto: string;
  dni: string;
  cantidadEstudiantes: number;
}

/** Resultado de la búsqueda de un estudiante vigente. */
export interface EstudianteEncontrado {
  estudianteId: string;
  nombreCompleto: string;
  dni: string;
  gradoActual: string | null;
  apoderadoPrincipal: string | null;
}

/** Apoderado nuevo creado con el estudiante, con lo que Autenticación necesita para darle cuenta. */
export interface ApoderadoCreado {
  apoderadoId: string;
  personaId: string;
  correoAcceso: string;
  nombres: string;
}

/** Estudiante creado con sus datos de persona y los apoderados que se crearon con él. */
export interface EstudianteCreado {
  estudianteId: string;
  personaId: string;
  apoderadosNuevos: ApoderadoCreado[];
}

/** Datos del estudiante nuevo y sus vínculos, tal como el adaptador los escribe en una transacción. */
export interface DatosEstudianteNuevo {
  estudiante: EstudianteNuevo;
  apoderados: VinculoConApoderado[];
}

/** Cuántos estudiantes se crearon y cuántos existentes se enlazaron al apoderado. */
export interface ResultadoVinculacion {
  estudiantesCreados: number;
  estudiantesVinculados: number;
}

/** Un apoderado del estudiante tal como está guardado, con a cuántos estudiantes tiene a cargo en total. */
export interface ApoderadoDelEstudiante {
  apoderadoId: string;
  personaId: string;
  nombreCompleto: string;
  dni: string;
  parentesco: Parentesco;
  esPrincipal: boolean;
  cantidadEstudiantes: number;
}

/** Un estudiante a cargo del apoderado tal como está guardado, con cuántos otros apoderados tiene. */
export interface EstudianteDelApoderado {
  estudianteId: string;
  nombreCompleto: string;
  dni: string;
  gradoActual: string | null;
  parentesco: Parentesco;
  esPrincipal: boolean;
  otrosApoderados: number;
  apoderadoPrincipal: string | null;
}

/** Qué cambió al reemplazar los estudiantes de un apoderado. */
export interface ResultadoReemplazoEstudiantes {
  estudiantesCreados: number;
  estudiantesVinculados: number;
  estudiantesQuitados: number;
}
