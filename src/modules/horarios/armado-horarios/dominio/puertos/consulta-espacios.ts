import type { EspacioResumen } from '../tipos/consultas.types.js';

/**
 * @description Puerto de lectura de los espacios (aulas y salas) que el armado de horarios ofrece y
 * valida.
 */
export abstract class ConsultaEspacios {
  /** Devuelve el espacio, o `null` si no existe. */
  abstract obtener(espacioId: string): Promise<EspacioResumen | null>;

  /** Todos los espacios activos, ordenados por nombre. */
  abstract listarActivos(): Promise<EspacioResumen[]>;
}
