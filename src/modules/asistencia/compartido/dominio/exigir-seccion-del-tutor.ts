import { ErrorAsistencia } from './errores/error-asistencia.js';
import type { SeccionDelTutor } from './tipos/asistencia-comun.types.js';

/**
 * Deja pasar la sección del tutor solo si existe y su docente está activo.
 *
 * @throws ErrorAsistencia `SIN_SECCION_TUTOR` si no hay sección, y `TUTOR_INACTIVO` si el docente tutor está
 * inactivo (por ejemplo, de licencia): conserva su tutoría, pero no registra ni consulta la asistencia.
 */
export function exigirSeccionDelTutor(seccion: SeccionDelTutor | null): SeccionDelTutor {
  if (!seccion) {
    throw ErrorAsistencia.sinSeccionTutor();
  }
  if (!seccion.tutorActivo) {
    throw ErrorAsistencia.tutorInactivo();
  }
  return seccion;
}
