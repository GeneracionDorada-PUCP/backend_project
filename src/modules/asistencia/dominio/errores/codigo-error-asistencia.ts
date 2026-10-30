/**
 * @description Motivos por los que el dominio rechaza una operación sobre la asistencia diaria. La
 * capa de aplicación los traduce a respuestas HTTP.
 */
export enum CodigoErrorAsistencia {
  SIN_SECCION_TUTOR = 'SIN_SECCION_TUTOR',
  SIN_CLASES_HOY = 'SIN_CLASES_HOY',
  REGISTRO_YA_EXISTE = 'REGISTRO_YA_EXISTE',
  REGISTRO_NO_EXISTE = 'REGISTRO_NO_EXISTE',
  ALUMNOS_INCOMPLETOS = 'ALUMNOS_INCOMPLETOS',
  MATRICULA_AJENA = 'MATRICULA_AJENA',
  ESTADO_OBLIGATORIO = 'ESTADO_OBLIGATORIO',
  SECCION_SIN_ALUMNOS = 'SECCION_SIN_ALUMNOS',
  FECHA_INVALIDA = 'FECHA_INVALIDA',
  FUERA_DEL_ANIO = 'FUERA_DEL_ANIO',
}
