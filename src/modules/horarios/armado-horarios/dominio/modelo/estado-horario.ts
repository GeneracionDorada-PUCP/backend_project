/**
 * @description Estado de un horario de sección. Los valores coinciden con el enum `estado_horario`
 * de la base de datos: PUBLICADO equivale a un horario aprobado.
 */
export enum EstadoHorario {
  BORRADOR = 'BORRADOR',
  PUBLICADO = 'PUBLICADO',
}
