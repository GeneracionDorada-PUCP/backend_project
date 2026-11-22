import type { DiaSemana } from '../../../armado-horarios/dominio/modelo/dia-semana.js';
import type { TipoCelda } from '../../../armado-horarios/dominio/modelo/tipo-celda.js';
import type { TipoFila } from '../../../armado-horarios/dominio/modelo/tipo-fila.js';
import type { Franja } from '../../../armado-horarios/dominio/tipos/horario.types.js';
import type { EspacioDeClase } from '../../../armado-horarios/dominio/tipos/matriz.types.js';

/** Espacio (aula o sala) con el nombre para mostrarlo. */
export interface EspacioConNombre {
  id: string;
  nombre: string;
}

/** Una hora pedagógica que el docente dicta en un día y una franja. */
export interface BloqueDelDocente {
  dia: DiaSemana;
  franjaId: string;
  /** Espacio propio de la hora; sin él, la clase usa el aula base de su sección. */
  espacio?: EspacioConNombre | null;
}

/** Curso que el docente dicta en una sección, con los bloques que ocupa en la semana. */
export interface ClaseDelDocente {
  seccionId: string;
  componenteId: string;
  /** Aula base de la sección donde se dicta; ausente o null si todavía no tiene. */
  aulaBase?: EspacioConNombre | null;
  bloques: readonly BloqueDelDocente[];
}

/**
 * Celda de la matriz del docente: vacía, inicio de una clase (con la cantidad de franjas que ocupa)
 * o una franja posterior que continúa la misma clase. Lleva la sección porque el docente puede
 * dictar en varias; el docente de la clase siempre es él, por eso no se repite.
 */
export type CeldaMiHorario =
  | { tipo: TipoCelda.VACIA }
  | ({ tipo: TipoCelda.INICIO; alto: number } & ClaseDeCelda)
  | ({ tipo: TipoCelda.CONTINUACION } & ClaseDeCelda);

interface ClaseDeCelda {
  componenteId: string;
  seccionId: string;
  /** Aula de la clase; ausente si no tiene espacio propio ni la sección aula base. */
  espacio?: EspacioDeClase;
}

export interface FilaFranjaMiHorario {
  tipo: TipoFila.FRANJA;
  franja: Franja;
  celdas: Record<DiaSemana, CeldaMiHorario>;
}

export interface FilaRecesoMiHorario {
  tipo: TipoFila.RECESO;
  despuesDeHora: number;
  horaInicio: string;
  horaFin: string;
  duracionMin: number;
}

export type FilaMiHorario = FilaFranjaMiHorario | FilaRecesoMiHorario;

/** Matriz semanal del docente: una fila por franja y una por receso, en orden. */
export interface MatrizMiHorario {
  filas: readonly FilaMiHorario[];
}
