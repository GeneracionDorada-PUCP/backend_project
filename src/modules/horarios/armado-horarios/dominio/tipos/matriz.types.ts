import { DiaSemana } from '../modelo/dia-semana.js';
import type { Franja } from './horario.types.js';

/**
 * Celda de la matriz: vacía, inicio de una clase (con la cantidad de franjas que ocupa) o una
 * franja posterior que continúa la misma clase.
 */
export type CeldaMatriz =
  | { tipo: 'VACIA' }
  | { tipo: 'INICIO'; componenteId: string; docenteId: string; alto: number }
  | { tipo: 'CONTINUACION'; componenteId: string; docenteId: string };

export interface FilaFranja {
  tipo: 'FRANJA';
  franja: Franja;
  celdas: Record<DiaSemana, CeldaMatriz>;
}

export interface FilaReceso {
  tipo: 'RECESO';
  despuesDeHora: number;
  horaInicio: string;
  horaFin: string;
  duracionMin: number;
}

export type FilaMatriz = FilaFranja | FilaReceso;

/** Matriz semanal de un horario: una fila por franja y una por receso, en orden. */
export interface Matriz {
  filas: readonly FilaMatriz[];
}
