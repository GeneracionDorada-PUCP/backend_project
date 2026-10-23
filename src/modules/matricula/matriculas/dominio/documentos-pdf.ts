import {
  FIRMA_PDF,
  TAMANO_MAXIMO_DOCUMENTO_BYTES,
  TIPO_MIME_PDF,
} from '../matriculas.constants.js';
import type { ArchivoSubido } from './matricula.types.js';

/**
 * Nombre original del archivo en UTF-8. Multer lo entrega en latin1, lo que estropea las tildes
 * y la ñ ("Partida de nacimiento - Muñoz.pdf").
 *
 * @param archivo archivo recibido por multer
 */
export function nombreOriginalUtf8(archivo: ArchivoSubido): string {
  return Buffer.from(archivo.originalname, 'latin1').toString('utf8');
}

/**
 * Verifica que cada archivo sea un PDF real (tipo MIME y firma `%PDF-`, para no aceptar
 * archivos renombrados) y que no supere los 5 MB (AD-H02: documentación solo en PDF).
 *
 * @param archivos archivos recibidos
 * @returns el primer problema encontrado, en lenguaje del usuario, o null si todos son válidos
 */
export function validarDocumentosPdf(archivos: ArchivoSubido[]): string | null {
  for (const archivo of archivos) {
    const nombre = nombreOriginalUtf8(archivo);
    const esPdf =
      archivo.mimetype === TIPO_MIME_PDF &&
      archivo.buffer.subarray(0, FIRMA_PDF.length).toString('latin1') === FIRMA_PDF;
    if (!esPdf) {
      return `El archivo '${nombre}' no es un PDF. Solo se aceptan documentos PDF`;
    }
    if (archivo.size > TAMANO_MAXIMO_DOCUMENTO_BYTES) {
      return `El archivo '${nombre}' supera el tamaño máximo de 5 MB`;
    }
  }
  return null;
}
