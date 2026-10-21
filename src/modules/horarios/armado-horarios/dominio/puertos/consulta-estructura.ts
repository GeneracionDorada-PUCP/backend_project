import type { CursoDelGrado } from '../tipos/horario.types.js';
import type { SeccionResumen } from '../tipos/consultas.types.js';

/**
 * @description Puerto de lectura de la estructura escolar: secciones y los cursos que
 * corresponden a cada grado, con sus horas semanales.
 */
export abstract class ConsultaEstructura {
  abstract obtenerSeccion(seccionId: string): Promise<SeccionResumen | null>;

  abstract listarSecciones(anioEscolarId: string, gradoId?: string): Promise<SeccionResumen[]>;

  abstract cursosDelGrado(gradoId: string): Promise<CursoDelGrado[]>;

  /** Nombre de cada curso indicado, aunque ya no pertenezca al grado; clave: id del curso. */
  abstract nombresDeCursos(componenteIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
}
