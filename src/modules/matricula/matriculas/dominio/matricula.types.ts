import { estado_matricula, parentesco } from '@prisma/client';

/**
 * @description Datos básicos de un estudiante nuevo que la familia inscribe (admisión, AD-H02)
 */
export interface DatosEstudianteNuevo {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  dni: string;
  fechaNacimiento: Date;
  genero?: string;
}

/** Cómo se asigna el apoderado al registrar un estudiante desde administración */
export type ModoApoderado = 'CREAR' | 'EXISTENTE';

/**
 * @description Registro de un estudiante nuevo desde el panel del administrador: crea el
 * estudiante y su matrícula pendiente, y crea al apoderado o vincula uno existente. Los datos del
 * apoderado nuevo solo se usan con el modo CREAR; con EXISTENTE basta su identificador.
 */
export interface DatosRegistroEstudianteAdmin {
  dniEstudiante: string;
  nombresEstudiante: string;
  apellidoPaternoEstudiante: string;
  apellidoMaternoEstudiante?: string;
  fechaNacimientoEstudiante: Date;
  generoEstudiante?: string;
  gradoId: string;
  anioEscolarId: string;
  parentesco: parentesco;
  modoApoderado: ModoApoderado;
  apoderadoId?: string;
  dniApoderado?: string;
  nombresApoderado?: string;
  apellidoPaternoApoderado?: string;
  apellidoMaternoApoderado?: string;
  fechaNacimientoApoderado?: Date;
  correoApoderado?: string;
  telefonoApoderado?: string;
}

/**
 * @description Filtros para el listado de matrículas
 */
export interface FiltroMatricula {
  anioEscolarId?: string;
  estado?: estado_matricula;
  seccionGradoAnioId?: string;
  buscar?: string;
}

/**
 * @description Archivo recibido por multer en memoria. Se declara aquí para no depender de
 * los tipos de multer, que no están instalados en el proyecto.
 */
export interface ArchivoSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export { EtapaContinuidad } from './etapa-continuidad.js';
