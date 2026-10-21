import { ZONA_HORARIA_COLEGIO } from '../modelo/configuracion-horario.constants.js';

/**
 * Devuelve la fecha calendario (`AAAA-MM-DD`) que corresponde a un instante en la zona horaria del
 * colegio. Sirve para comparar contra fechas sin hora, como el inicio de clases.
 */
export function fechaEnLima(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA_COLEGIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante);
}
