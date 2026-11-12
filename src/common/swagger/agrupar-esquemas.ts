import type { OpenAPIObject } from '@nestjs/swagger';
import { compararEsquemas } from './ordenar-esquemas.js';

export interface GrupoEsquemas {
  nombre: string;
  esquemas: string[];
}

const GRUPO_SIN_USO = 'Otros';
const METODOS_HTTP = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

interface Operacion {
  tags?: string[];
  parameters?: unknown;
  requestBody?: unknown;
  responses?: unknown;
}

function referenciasDe(valor: unknown, acumulado: Set<string> = new Set()): Set<string> {
  if (Array.isArray(valor)) {
    valor.forEach((elemento) => referenciasDe(elemento, acumulado));
  } else if (valor && typeof valor === 'object') {
    for (const [clave, contenido] of Object.entries(valor)) {
      if (clave === '$ref' && typeof contenido === 'string') {
        acumulado.add(contenido.split('/').pop() ?? contenido);
      } else {
        referenciasDe(contenido, acumulado);
      }
    }
  }
  return acumulado;
}

function alcanzablesDesde(
  nombre: string,
  esquemas: Record<string, unknown>,
  vistos: Set<string> = new Set(),
): Set<string> {
  if (vistos.has(nombre)) {
    return vistos;
  }
  vistos.add(nombre);
  for (const referencia of referenciasDe(esquemas[nombre])) {
    alcanzablesDesde(referencia, esquemas, vistos);
  }
  return vistos;
}

type Contadores = Map<string, Map<string, number>>;

function sumar(contadores: Contadores, esquema: string, etiqueta: string): void {
  const porEtiqueta = contadores.get(esquema) ?? new Map<string, number>();
  porEtiqueta.set(etiqueta, (porEtiqueta.get(etiqueta) ?? 0) + 1);
  contadores.set(esquema, porEtiqueta);
}

function veces(contadores: Contadores, esquema: string, etiqueta: string): number {
  return contadores.get(esquema)?.get(etiqueta) ?? 0;
}

/** Cuántas veces usa cada etiqueta cada esquema, y cuántos esquemas alcanza cada etiqueta. */
interface UsoDeEsquemas {
  directos: Contadores;
  transitivos: Contadores;
  alcanceDeLaEtiqueta: Map<string, Set<string>>;
}

/** Recorre las operaciones del documento y cuenta qué esquemas usa cada etiqueta. */
function contarUsoPorEtiqueta(
  documento: OpenAPIObject,
  esquemas: Record<string, unknown>,
): UsoDeEsquemas {
  const uso: UsoDeEsquemas = {
    directos: new Map(),
    transitivos: new Map(),
    alcanceDeLaEtiqueta: new Map(),
  };

  for (const camino of Object.values(documento.paths ?? {})) {
    for (const metodo of METODOS_HTTP) {
      const operacion = (camino as Record<string, Operacion | undefined>)[metodo];
      if (operacion) {
        contarOperacion(operacion, esquemas, uso);
      }
    }
  }
  return uso;
}

/** Suma al uso los esquemas que una operación referencia, de forma directa y por alcance. */
function contarOperacion(
  operacion: Operacion,
  esquemas: Record<string, unknown>,
  uso: UsoDeEsquemas,
): void {
  const etiqueta = operacion.tags?.[0] ?? GRUPO_SIN_USO;
  const alcance = uso.alcanceDeLaEtiqueta.get(etiqueta) ?? new Set<string>();
  uso.alcanceDeLaEtiqueta.set(etiqueta, alcance);

  const usados = referenciasDe({
    parameters: operacion.parameters,
    requestBody: operacion.requestBody,
    responses: operacion.responses,
  });
  for (const esquema of usados) {
    sumar(uso.directos, esquema, etiqueta);
    for (const alcanzado of alcanzablesDesde(esquema, esquemas)) {
      sumar(uso.transitivos, alcanzado, etiqueta);
      alcance.add(alcanzado);
    }
  }
}

/** Etiqueta bajo la que se muestra un esquema, según el criterio de `agruparEsquemasPorEtiqueta`. */
function etiquetaPrincipal(esquema: string, uso: UsoDeEsquemas): string {
  const candidatas = [...(uso.transitivos.get(esquema)?.keys() ?? [])];
  const principal = candidatas.sort(
    (a, b) =>
      veces(uso.directos, esquema, b) - veces(uso.directos, esquema, a) ||
      veces(uso.transitivos, esquema, b) - veces(uso.transitivos, esquema, a) ||
      (uso.alcanceDeLaEtiqueta.get(a)?.size ?? 0) - (uso.alcanceDeLaEtiqueta.get(b)?.size ?? 0) ||
      a.localeCompare(b, 'es'),
  )[0];
  return principal ?? GRUPO_SIN_USO;
}

/**
 * Agrupa los esquemas del documento OpenAPI bajo la etiqueta de los endpoints que los usan, para
 * que Swagger UI pueda mostrarlos con los mismos grupos que los endpoints. Si varias etiquetas
 * usan un esquema, gana la que lo referencia directamente más veces; si hay empate, la que lo
 * alcanza más veces y, luego, la de menor tamaño (la más específica).
 */
export function agruparEsquemasPorEtiqueta(documento: OpenAPIObject): GrupoEsquemas[] {
  const esquemas = (documento.components?.schemas ?? {}) as Record<string, unknown>;
  const uso = contarUsoPorEtiqueta(documento, esquemas);

  const grupos = new Map<string, string[]>();
  for (const esquema of Object.keys(esquemas)) {
    const principal = etiquetaPrincipal(esquema, uso);
    grupos.set(principal, [...(grupos.get(principal) ?? []), esquema]);
  }

  return [...grupos.entries()]
    .sort(([a], [b]) => {
      if (a === GRUPO_SIN_USO || b === GRUPO_SIN_USO) {
        return a === GRUPO_SIN_USO ? 1 : -1;
      }
      return a.localeCompare(b, 'es');
    })
    .map(([nombre, nombres]) => ({ nombre, esquemas: nombres.sort(compararEsquemas) }));
}

/**
 * Reordena los esquemas del documento para que cada grupo quede contiguo y en el mismo orden que
 * `agruparEsquemasPorEtiqueta`.
 */
export function ordenarEsquemasPorGrupos<T>(
  esquemas: Record<string, T>,
  grupos: readonly GrupoEsquemas[],
): Record<string, T> {
  return Object.fromEntries(
    grupos.flatMap((grupo) => grupo.esquemas.map((nombre) => [nombre, esquemas[nombre]])),
  );
}
