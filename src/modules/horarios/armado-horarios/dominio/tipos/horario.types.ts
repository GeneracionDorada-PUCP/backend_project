import { CodigoAdvertencia } from '../modelo/codigo-advertencia.js';
import { DiaSemana } from '../modelo/dia-semana.js';
import { EstadoCurso } from '../modelo/estado-curso.js';
import { TipoCruce } from '../modelo/tipo-cruce.js';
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

/** Franja en que un espacio ya está ocupado por una clase de otra sección del mismo año. */
export interface OcupacionEspacio {
  espacioId: string;
  seccionId: string;
  dia: DiaSemana;
  franjaId: string;
}

/** Conflicto detectado al colocar una clase. */
export interface Cruce {
  tipo: TipoCruce;
  dia: DiaSemana;
  franjaId: string;
  seccionId?: string;
  espacioId?: string;
}

/** Clase que se quiere colocar: un curso con su docente en franjas consecutivas de un día. */
export interface ClaseSolicitada {
  componenteId: string;
  docenteId: string;
  dia: DiaSemana;
  franjaIds: readonly string[];
  /** Espacio propio de la clase; sin él se usa el aula base de la sección. */
  espacioId?: string | null;
}

/** Datos externos necesarios para validar la colocación de una clase. */
export interface ContextoColocacion {
  jornada: Jornada;
  ocupacionDocente: readonly OcupacionDocente[];
  horasSemanales: number | null;
  /** Lo que otras secciones ya ocupan de los espacios, para detectar choques de espacio. */
  ocupacionEspacio?: readonly OcupacionEspacio[];
  /** Aula base de la sección: es el espacio de las clases que no tienen espacio propio. */
  aulaBaseId?: string | null;
}

/** Bloques consecutivos de un mismo curso en un mismo día, que se muestran como una celda. */
export interface Sesion {
  componenteId: string;
  docenteId: string;
  dia: DiaSemana;
  franjaIds: readonly string[];
  /** Espacio propio de la sesión; ausente cuando usa el aula base de la sección. */
  espacioId?: string;
}

/** Avance de un curso frente a las horas semanales que le corresponden. */
export interface AvanceCurso {
  componenteId: string;
  nombre: string;
  horasRequeridas: number | null;
  horasAsignadas: number;
  docenteId: string | null;
  estado: EstadoCurso;
}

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
