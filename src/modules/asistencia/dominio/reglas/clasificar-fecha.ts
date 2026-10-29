import { esDiaLectivo } from '../../../../common/fechas/dia-lectivo.js';
import type { TipoDia } from '../tipos/asistencia.types.js';

/**
 * Clasifica una fecha respecto de hoy. Los fines de semana no hay clases, sin importar si ya pasaron
 * o aún no llegan; entre los días lectivos solo "hoy" admite registrar y corregir.
 *
 * @param fecha Fecha consultada, `AAAA-MM-DD`.
 * @param hoy Fecha actual en la zona horaria del colegio, `AAAA-MM-DD`.
 */
export function clasificarFecha(fecha: string, hoy: string): TipoDia {
  if (!esDiaLectivo(fecha)) {
    return 'SIN_CLASES';
  }
  if (fecha > hoy) {
    return 'FUTURO';
  }
  return fecha === hoy ? 'HOY' : 'PASADO';
}
