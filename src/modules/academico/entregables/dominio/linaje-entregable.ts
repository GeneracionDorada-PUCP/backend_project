import {
  competenciasDe,
  competenciasEfectivas,
  type CompetenciaAsociada,
  type NodoConCompetencias,
} from './competencias-entregable.js';

/** Nodo mínimo de un entregable para recorrer su jerarquía. */
export interface NodoLinaje extends NodoConCompetencias {
  id: string;
  titulo: string;
  entregable_padre_id: string | null;
}

export interface LinajeEntregable {
  /** Competencia principal, propia o heredada del ancestro más cercano. */
  competencia: CompetenciaAsociada | null;
  /** Todas las competencias que evalúa, propias o heredadas del ancestro más cercano. */
  competencias: CompetenciaAsociada[];
  /** Falso cuando las competencias vienen de un ancestro (o no hay). */
  competenciaPropia: boolean;
  /** Ancestros del más cercano al más lejano; el primero es la unidad contenedora. */
  ancestros: NodoLinaje[];
}

/**
 * Resuelve la competencia efectiva y los ancestros de un entregable (RC-CAL-03). Es de solo
 * lectura y corta posibles ciclos para no quedar en un bucle con datos inconsistentes.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-11-03
 */
export function resolverLinaje<T extends NodoLinaje>(
  nodo: T,
  porId: Map<string, T>,
): LinajeEntregable {
  const ancestros: NodoLinaje[] = [];
  const vistos = new Set<string>([nodo.id]);
  let padreId = nodo.entregable_padre_id;
  while (padreId && !vistos.has(padreId)) {
    vistos.add(padreId);
    const padre = porId.get(padreId);
    if (!padre) {
      break;
    }
    ancestros.push(padre);
    padreId = padre.entregable_padre_id;
  }
  const competencias = competenciasEfectivas(nodo, porId);
  return {
    competencia: competencias[0] ?? null,
    competencias,
    competenciaPropia: competenciasDe(nodo).length > 0,
    ancestros,
  };
}
