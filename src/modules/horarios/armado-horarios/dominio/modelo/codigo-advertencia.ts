/**
 * @description Situaciones que dejan un horario desactualizado respecto de la configuración: un
 * docente que ya no está disponible, un curso que ya no es del grado, o horas semanales que cambiaron.
 */
export enum CodigoAdvertencia {
  DOCENTE_NO_DISPONIBLE = 'DOCENTE_NO_DISPONIBLE',
  CURSO_FUERA_DEL_GRADO = 'CURSO_FUERA_DEL_GRADO',
  HORAS_MODIFICADAS = 'HORAS_MODIFICADAS',
}
