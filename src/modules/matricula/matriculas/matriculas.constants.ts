import { estado_matricula } from '@prisma/client';

/** Días de plazo para pagar el derecho de matrícula cuando el año escolar ya empezó. */
export const DIAS_PLAZO_PAGO_MATRICULA = 7;

/** Tamaño máximo de cada documento PDF adjunto a la matrícula (5 MB). */
export const TAMANO_MAXIMO_DOCUMENTO_BYTES = 5 * 1024 * 1024;

/** Cantidad máxima de documentos que se pueden adjuntar en una sola carga. */
export const MAXIMO_DOCUMENTOS_POR_CARGA = 10;

/** Tipo MIME aceptado para la documentación de matrícula (AD-H02: solo PDF). */
export const TIPO_MIME_PDF = 'application/pdf';

/** Firma con la que empieza todo archivo PDF; evita aceptar archivos renombrados. */
export const FIRMA_PDF = '%PDF-';

/** Carpeta por defecto donde se guardan los documentos si no se define DOCUMENTOS_DIR. */
export const DIRECTORIO_DOCUMENTOS_POR_DEFECTO = 'storage/matriculas';

/** Prefijo del código de estudiante generado automáticamente en la admisión. */
export const PREFIJO_CODIGO_ESTUDIANTE = 'EST';

/**
 * Nombre con el que se guarda el certificado médico que sustenta la exoneración de Educación
 * Física; el almacén le antepone la fecha de carga.
 */
export const NOMBRE_CERTIFICADO_EDUCACION_FISICA = 'certificado-educacion-fisica.pdf';

/** Prefijo del código de solicitud que se muestra en la revisión (SOL-2027-1A2B3C). */
export const PREFIJO_CODIGO_SOLICITUD = 'SOL';

/** Tiempo máximo de las transacciones de matrícula; la BD en RDS añade latencia por consulta. */
export const OPCIONES_TRANSACCION = { timeout: 20000, maxWait: 10000 };

/**
 * Estados de matrícula que no ocupan vacante ni permiten continuar al año siguiente (AD-H01):
 * la matrícula anulada y la del estudiante retirado.
 */
export const ESTADOS_MATRICULA_SIN_VACANTE: estado_matricula[] = [
  estado_matricula.ANULADA,
  estado_matricula.RETIRADO,
];

/** Máximo de caracteres del motivo del descuento (columna matricula.motivo_descuento). */
export const LONGITUD_MAXIMA_MOTIVO_DESCUENTO = 250;

/** Máximo de caracteres del motivo de retiro (columna matricula.motivo_retiro). */
export const LONGITUD_MAXIMA_MOTIVO_RETIRO = 250;
