import { inspect } from 'node:util';

/** Lo que winston entrega para escribir una línea: los datos conocidos y cualquier otro que se haya agregado. */
export interface DatosDeLinea {
  timestamp?: unknown;
  level: string;
  message: unknown;
  context?: unknown;
  stack?: unknown;
}

/** Un texto se escribe tal cual; cualquier otro valor (objeto, error) se escribe legible. */
export function aTexto(valor: unknown): string {
  return typeof valor === 'string' ? valor : inspect(valor, { depth: 4, breakLength: Infinity });
}

/**
 * Arma una línea del registro: la hora, la inicial del nivel, el contexto (si lo hay), el mensaje y,
 * en una línea aparte, la pila (si la hay).
 */
export function formatearLinea(log: DatosDeLinea): string {
  const contexto = log.context ? ` [${aTexto(log.context)}]` : '';
  const pila = log.stack ? `\n${aTexto(log.stack)}` : '';
  return `${aTexto(log.timestamp)} - [${log.level.toUpperCase().charAt(0)}]${contexto} ${aTexto(log.message)}${pila}`;
}
