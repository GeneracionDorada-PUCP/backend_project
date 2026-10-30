import type {
  AlumnoConfirmado,
  RegistroEntrada,
  RegistroGuardado,
} from '../tipos/asistencia.types.js';
import type { planificarCorreccion } from '../reglas/planificar-correccion.js';

/**
 * @description Puerto de persistencia de la asistencia diaria: los alumnos confirmados de una sección y
 * los registros de un día.
 */
export abstract class RepositorioAsistencia {
  /** Lista a los alumnos con matrícula confirmada en la sección, ordenados por apellidos y nombres. */
  abstract listarAlumnosConfirmados(seccionId: string): Promise<AlumnoConfirmado[]>;

  /** Lista los registros guardados de la sección en la fecha, incluidos los de matrículas anuladas. */
  abstract listarRegistros(seccionId: string, fecha: string): Promise<RegistroGuardado[]>;

  /**
   * Inserta los registros del día en una sola operación.
   *
   * @throws ErrorAsistencia `REGISTRO_YA_EXISTE` si alguna matrícula ya tiene registro en la fecha,
   * incluso cuando otra petición lo guardó entre la lectura y la escritura.
   */
  abstract crearRegistros(fecha: string, registros: readonly RegistroEntrada[]): Promise<void>;

  /** Aplica el plan de corrección (altas y cambios) en una sola transacción. */
  abstract corregirRegistros(
    fecha: string,
    plan: ReturnType<typeof planificarCorreccion>,
  ): Promise<void>;
}
