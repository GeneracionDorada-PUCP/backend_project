import type { DocenteAsignacionEntity } from '../docente-asignacion.entity.js';
import type { DocenteTutoriaEntity } from '../docente-tutoria.entity.js';
import type { FiltroAsignacionesDocente } from '../docente.types.js';

/**
 * @description Puerto de lectura de la carga de un docente: los cursos que dicta y las secciones donde es tutor.
 */
export abstract class RepositorioCargaDocente {
  /** El perfil de docente de la cuenta; `null` si la cuenta no tiene perfil de docente. */
  abstract docenteDeLaCuenta(cuentaId: string): Promise<{ id: string } | null>;

  /** Cursos asignados al docente, opcionalmente de un año escolar o de un periodo académico, por sección. */
  abstract asignaciones(
    docenteId: string,
    filtro: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]>;

  /** Una asignación del docente con su detalle; `null` si no existe o no es de ese docente. */
  abstract asignacion(
    docenteId: string,
    asignacionId: string,
  ): Promise<DocenteAsignacionEntity | null>;

  /** Secciones donde el docente es tutor, opcionalmente de un año escolar, las más recientes primero. */
  abstract tutorias(docenteId: string, anioEscolarId?: string): Promise<DocenteTutoriaEntity[]>;
}
