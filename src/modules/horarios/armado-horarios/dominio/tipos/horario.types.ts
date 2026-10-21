import { DiaSemana } from '../modelo/dia-semana.js';
import type { Jornada } from '../modelo/jornada.js';

/** Hora pedagógica de la jornada. Las horas van en formato `HH:mm`. */
export interface Franja {
  id: string;
  orden: number;
  horaInicio: string;
  horaFin: string;
}

/** Receso de la jornada: ocurre después de la hora pedagógica indicada. Es solo visual. */
export interface Receso {
  despuesDeHora: number;
  duracionMin: number;
}

/** Curso que corresponde al grado de la sección, con sus horas pedagógicas por semana. */
export interface CursoDelGrado {
  componenteId: string;
  nombre: string;
  horasSemanales: number | null;
}

/** Franja que un docente ya ocupa en el horario de otra sección del mismo año. */
export interface OcupacionDocente {
  docenteId: string;
  seccionId: string;
  dia: DiaSemana;
  franjaId: string;
}

export type TipoCruce = 'SECCION' | 'DOCENTE';

/** Conflicto detectado al colocar una clase. */
export interface Cruce {
  tipo: TipoCruce;
  dia: DiaSemana;
  franjaId: string;
  seccionId?: string;
}

/** Clase que se quiere colocar: un curso con su docente en franjas consecutivas de un día. */
export interface ClaseSolicitada {
  componenteId: string;
  docenteId: string;
  dia: DiaSemana;
  franjaIds: readonly string[];
}

/** Datos externos necesarios para validar la colocación de una clase. */
export interface ContextoColocacion {
  jornada: Jornada;
  ocupacionDocente: readonly OcupacionDocente[];
  horasSemanales: number | null;
}

/** Bloques consecutivos de un mismo curso en un mismo día, que se muestran como una celda. */
export interface Sesion {
  componenteId: string;
  docenteId: string;
  dia: DiaSemana;
  franjaIds: readonly string[];
}

export type EstadoCurso = 'COMPLETO' | 'INCOMPLETO' | 'EXCEDIDO' | 'SIN_HORAS_DEFINIDAS';

/** Avance de un curso frente a las horas semanales que le corresponden. */
export interface AvanceCurso {
  componenteId: string;
  nombre: string;
  horasRequeridas: number | null;
  horasAsignadas: number;
  docenteId: string | null;
  estado: EstadoCurso;
}

/**
 * Situaciones que dejan un horario desactualizado respecto de la configuración: un docente que ya
 * no está disponible, un curso que ya no es del grado, o horas semanales que cambiaron.
 */
export type CodigoAdvertencia =
  'DOCENTE_NO_DISPONIBLE' | 'CURSO_FUERA_DEL_GRADO' | 'HORAS_MODIFICADAS';

/** Aviso sobre un curso del horario que requiere revisión; no impide ver el horario. */
export interface Advertencia {
  codigo: CodigoAdvertencia;
  mensaje: string;
  componenteId: string;
  docenteId?: string;
}

export interface ResultadoCompletitud {
  completo: boolean;
  cursos: readonly AvanceCurso[];
}
