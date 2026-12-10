import type { Prisma } from '@prisma/client';

/** Competencia curricular asociada a un entregable. */
export interface CompetenciaAsociada {
  id: string;
  nombre: string;
}

/** Nodo de entregable con su competencia principal y, si las tiene, las adicionales. */
export interface NodoConCompetencias {
  competencia_id: string | null;
  competencia?: CompetenciaAsociada | null;
  entregable_competencia?: { competencia: CompetenciaAsociada }[];
}

interface NodoJerarquico extends NodoConCompetencias {
  id: string;
  entregable_padre_id: string | null;
}

/** Selección de Prisma de las competencias adicionales, para usar dentro de un `select`. */
export const SELECCION_COMPETENCIAS_ADICIONALES = {
  select: { competencia: { select: { id: true, nombre: true } } },
  orderBy: { competencia: { nombre: 'asc' } },
} satisfies Prisma.entregable$entregable_competenciaArgs;

/**
 * Competencias propias de un entregable, sin repetir: primero la principal (`competencia_id`) y
 * luego las adicionales.
 *
 * @author Equipo Académico
 * @date 2026-12-09
 */
export function competenciasDe(nodo: NodoConCompetencias): CompetenciaAsociada[] {
  if (!nodo.competencia_id) {
    return [];
  }
  const principal = { id: nodo.competencia_id, nombre: nodo.competencia?.nombre ?? '' };
  const adicionales = (nodo.entregable_competencia ?? []).map(({ competencia }) => competencia);
  return [
    principal,
    ...adicionales.filter(
      (competencia, indice) =>
        competencia.id !== principal.id &&
        adicionales.findIndex(({ id }) => id === competencia.id) === indice,
    ),
  ];
}

/**
 * Competencias efectivas de un entregable: las propias o, si no tiene, las del ancestro más
 * cercano que las tenga. Corta posibles ciclos para no quedar en un bucle con datos inconsistentes.
 */
export function competenciasEfectivas<T extends NodoJerarquico>(
  nodo: T,
  porId: Map<string, T>,
): CompetenciaAsociada[] {
  const visitados = new Set<string>();
  let actual: T | undefined = nodo;
  while (actual && !visitados.has(actual.id)) {
    const competencias = competenciasDe(actual);
    if (competencias.length) {
      return competencias;
    }
    visitados.add(actual.id);
    actual = actual.entregable_padre_id ? porId.get(actual.entregable_padre_id) : undefined;
  }
  return [];
}
