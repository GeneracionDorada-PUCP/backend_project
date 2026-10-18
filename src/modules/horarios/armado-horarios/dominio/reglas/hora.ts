/** Minutos que tiene una hora, usado al operar con horas en formato HH:mm. */
const MINUTOS_POR_HORA = 60;

/**
 * Convierte una hora `HH:mm` en minutos desde la medianoche.
 */
export function aMinutos(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * MINUTOS_POR_HORA + minutos;
}

/**
 * Convierte minutos desde la medianoche en una hora `HH:mm`.
 */
export function desdeMinutos(totalMinutos: number): string {
  const horas = Math.floor(totalMinutos / MINUTOS_POR_HORA);
  const minutos = totalMinutos % MINUTOS_POR_HORA;
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
}

/**
 * Suma minutos a una hora `HH:mm`.
 */
export function sumarMinutos(hora: string, minutos: number): string {
  return desdeMinutos(aMinutos(hora) + minutos);
}
