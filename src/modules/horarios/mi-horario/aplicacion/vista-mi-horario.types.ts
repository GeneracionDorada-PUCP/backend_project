import type {
  AnioConClases,
  CursoDelDocente,
  SeccionDelDocente,
} from '../dominio/puertos/consulta-mi-horario.js';
import type { MatrizMiHorario } from '../dominio/tipos/mi-horario.types.js';

/**
 * Semana del docente lista para mostrar. `matriz` es null cuando no hay nada que dibujar (sin clases
 * aprobadas o sin jornada configurada); entonces `mensaje` dice por qué.
 */
export interface VistaMiHorario {
  anioEscolarId: string | null;
  anio: number | null;
  /** Años en los que el docente tiene clases aprobadas, para que pueda cambiar de año. */
  anios: AnioConClases[];
  matriz: MatrizMiHorario | null;
  cursos: CursoDelDocente[];
  secciones: SeccionDelDocente[];
  fechaUltimaAprobacion: Date | null;
  /** Verdadero si la aprobación más reciente es de hace pocos días: la pantalla lo avisa. */
  cambioReciente: boolean;
  /** El perfil de docente está activo; si no, ve su horario igual y la pantalla avisa que está inactivo. */
  docenteActivo: boolean;
  mensaje: string | null;
}
