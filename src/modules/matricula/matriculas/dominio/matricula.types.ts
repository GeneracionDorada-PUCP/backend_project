import { estado_matricula } from '@prisma/client';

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
