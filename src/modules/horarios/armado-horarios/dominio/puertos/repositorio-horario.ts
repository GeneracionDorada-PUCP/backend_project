import { EstadoHorario } from '../modelo/estado-horario.js';
import { HorarioEntity } from '../modelo/horario.entity.js';

/**
 * @description Puerto de persistencia del horario de una sección. Se trabaja con el horario
 * completo (asignaciones y bloques): `guardar` debe aplicar todos los cambios juntos o ninguno.
 */
export abstract class RepositorioHorario {
  abstract buscarPorSeccion(seccionId: string): Promise<HorarioEntity | null>;

  /** Crea un horario vacío en borrador para la sección. */
  abstract crear(seccionId: string): Promise<HorarioEntity>;

  /** Guarda el estado completo del horario: asignaciones, bloques, aprobación. */
  abstract guardar(horario: HorarioEntity): Promise<void>;

  /** Estado del horario de cada sección que ya tiene uno. */
  abstract estadosPorSecciones(
    seccionIds: readonly string[],
  ): Promise<ReadonlyMap<string, EstadoHorario>>;
}
