import { ErrorAsistencia } from '../../../compartido/dominio/errores/error-asistencia.js';
import type { RegistroEntrada } from '../tipos/asistencia.types.js';

/**
 * Exige que el registro del día incluya a cada alumno confirmado de la sección exactamente una vez.
 *
 * @param esperadas Matrículas confirmadas de la sección.
 * @param enviados Registros recibidos.
 * @throws ErrorAsistencia `SECCION_SIN_ALUMNOS` si no hay matrículas esperadas, o
 * `ALUMNOS_INCOMPLETOS` (con las que faltan y las que sobran o se repiten) si no coinciden.
 */
export function validarDiaCompleto(
  esperadas: readonly string[],
  enviados: readonly RegistroEntrada[],
): void {
  if (esperadas.length === 0) {
    throw ErrorAsistencia.seccionSinAlumnos();
  }

  const esperadasSet = new Set(esperadas);
  const vistas = new Set<string>();
  const sobran: string[] = [];

  for (const { matriculaId } of enviados) {
    if (esperadasSet.has(matriculaId) && !vistas.has(matriculaId)) {
      vistas.add(matriculaId);
    } else {
      sobran.push(matriculaId);
    }
  }

  const faltan = esperadas.filter((matriculaId) => !vistas.has(matriculaId));

  if (faltan.length > 0 || sobran.length > 0) {
    throw ErrorAsistencia.alumnosIncompletos(faltan, sobran);
  }
}
