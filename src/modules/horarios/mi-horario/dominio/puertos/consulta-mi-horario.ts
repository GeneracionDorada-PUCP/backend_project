import type { EstadoAnioEscolar } from '../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';
import type { ClaseDelDocente } from '../tipos/mi-horario.types.js';

/** Año escolar en el que el docente tiene clases de horarios aprobados. */
export interface AnioConClases {
  id: string;
  anio: number;
  activo: EstadoAnioEscolar;
}

/** Sección donde el docente dicta, con el nombre del grado para mostrarla («3.° de secundaria A»). */
export interface SeccionDelDocente {
  id: string;
  nombre: string;
  gradoNombre: string;
}

/** Curso que el docente dicta, con su nombre para mostrarlo. */
export interface CursoDelDocente {
  componenteId: string;
  nombre: string;
}

/** Todo lo aprobado que dicta el docente en un año. */
export interface ClasesAprobadas {
  clases: ClaseDelDocente[];
  cursos: CursoDelDocente[];
  secciones: SeccionDelDocente[];
  /** La aprobación más reciente entre los horarios de esas clases; null si no hay ninguna fecha. */
  fechaUltimaAprobacion: Date | null;
}

/**
 * @description Puerto de lectura de lo que el docente dicta en horarios aprobados. Solo consulta:
 * nunca devuelve clases de horarios en borrador ni de otro docente.
 */
export abstract class ConsultaMiHorario {
  /**
   * Identificador del docente de la cuenta y si su perfil está activo, o null si la cuenta no tiene registro de
   * docente. Un docente inactivo (por ejemplo, de licencia) sigue viendo su horario.
   */
  abstract docenteDeLaCuenta(cuentaId: string): Promise<{ id: string; activo: boolean } | null>;

  /** Años en los que el docente tiene clases en horarios aprobados. */
  abstract aniosConClasesAprobadas(docenteId: string): Promise<AnioConClases[]>;

  /** Clases del docente en horarios aprobados de un año, con los nombres que la pantalla muestra. */
  abstract clasesAprobadas(docenteId: string, anioEscolarId: string): Promise<ClasesAprobadas>;
}
