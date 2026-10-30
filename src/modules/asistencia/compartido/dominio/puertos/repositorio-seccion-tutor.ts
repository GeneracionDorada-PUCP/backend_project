import type { SeccionDelTutor } from '../tipos/asistencia-comun.types.js';

/**
 * @description Puerto que resuelve la sección que tutorea una cuenta. Lo usan el registro diario y el
 * reporte de asistencia.
 */
export abstract class RepositorioSeccionTutor {
  /**
   * Devuelve la sección que la cuenta tutorea en el año escolar activo, o `null` si no tiene una o
   * no hay año activo.
   */
  abstract buscarSeccionDelTutor(cuentaId: string): Promise<SeccionDelTutor | null>;
}
