import type { EspacioResumen } from '../tipos/consultas.types.js';

/**
 * @description Puerto de lectura de los espacios (aulas y salas) que el armado de horarios ofrece y
 * valida.
 */
export abstract class ConsultaEspacios {
  /** Devuelve el espacio, o `null` si no existe. */
  abstract obtener(espacioId: string): Promise<EspacioResumen | null>;

  /** Los espacios que existan entre los indicados (activos o no), en una sola lectura. */
  abstract obtenerVarios(espacioIds: readonly string[]): Promise<EspacioResumen[]>;

  /** Todos los espacios activos, ordenados por nombre. */
  abstract listarActivos(): Promise<EspacioResumen[]>;
}
