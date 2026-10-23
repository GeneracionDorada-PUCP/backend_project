import type { DocumentoMatriculaEntity } from './documento-matricula.entity.js';

/**
 * @description Puerto de almacenamiento de la documentación PDF de la matrícula (AD-H02).
 * Es una clase abstracta para usarla como token de inyección; la implementación vive en
 * `infraestructura/`. Así, pasar del disco local a S3 no cambia el servicio de matrícula.
 */
export abstract class AlmacenDocumentos {
  /**
   * Guarda un documento de la matrícula y devuelve sus datos
   */
  abstract guardar(
    matriculaId: string,
    nombreOriginal: string,
    contenido: Buffer,
  ): Promise<DocumentoMatriculaEntity>;

  /**
   * Lista los documentos guardados de una matrícula
   */
  abstract listar(matriculaId: string): Promise<DocumentoMatriculaEntity[]>;

  /**
   * Devuelve el contenido de un documento, o null si no existe
   */
  abstract leer(matriculaId: string, nombre: string): Promise<Buffer | null>;
}
