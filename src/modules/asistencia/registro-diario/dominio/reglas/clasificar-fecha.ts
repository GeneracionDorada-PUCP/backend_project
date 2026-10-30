import { esDiaLectivo } from '../../../../../common/fechas/dia-lectivo.js';
import type { RangoAnioEscolar, TipoDia } from '../tipos/asistencia.types.js';

/**
 * Clasifica una fecha respecto de hoy y del año escolar. Fuera del año no se registra nada, así que
 * prevalece sobre las demás clases; dentro de él, los fines de semana no hay clases, sin importar si
 * ya pasaron o aún no llegan, y entre los días lectivos solo "hoy" admite registrar y corregir.
 *
 * @param fecha Fecha consultada, `AAAA-MM-DD`.
 * @param hoy Fecha actual en la zona horaria del colegio, `AAAA-MM-DD`.
 * @param anio Primer y último día del año escolar, ambos incluidos.
 */
export function clasificarFecha(fecha: string, hoy: string, anio: RangoAnioEscolar): TipoDia {
  if (fecha < anio.inicio || fecha > anio.fin) {
    return 'FUERA_DEL_ANIO';
  }
  if (!esDiaLectivo(fecha)) {
    return 'SIN_CLASES';
  }
  if (fecha > hoy) {
    return 'FUTURO';
  }
  return fecha === hoy ? 'HOY' : 'PASADO';
}
