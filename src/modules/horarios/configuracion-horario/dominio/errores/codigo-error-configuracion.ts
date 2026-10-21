/**
 * @description Motivos por los que el dominio rechaza una operación sobre la jornada escolar. La
 * capa de aplicación los traduce a respuestas HTTP.
 */
export enum CodigoErrorConfiguracion {
  ANIO_NO_ENCONTRADO = 'ANIO_NO_ENCONTRADO',
  JORNADA_NO_CONFIGURADA = 'JORNADA_NO_CONFIGURADA',
  JORNADA_INVALIDA = 'JORNADA_INVALIDA',
  ANIO_CERRADO = 'ANIO_CERRADO',
  CLASES_INICIADAS = 'CLASES_INICIADAS',
  FRANJA_EN_USO = 'FRANJA_EN_USO',
}
