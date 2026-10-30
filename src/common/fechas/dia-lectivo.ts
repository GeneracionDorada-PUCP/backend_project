/**
 * Indica si en la fecha (`AAAA-MM-DD`) hay clases: de lunes a viernes. El día de la semana se calcula
 * en UTC sobre la fecha sin hora, para que el resultado no dependa de la zona horaria del servidor.
 */
export function esDiaLectivo(fecha: string): boolean {
  const diaSemana = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  return diaSemana !== 0 && diaSemana !== 6;
}
