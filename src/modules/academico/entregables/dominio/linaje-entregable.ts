/** Nodo mínimo de un entregable para recorrer su jerarquía. */
export interface NodoLinaje {
  id: string;
  titulo: string;
  entregable_padre_id: string | null;
  competencia_id: string | null;
  competencia: { id: string; nombre: string } | null;
}

export interface LinajeEntregable {
  /** Competencia propia o heredada del ancestro más cercano. */
  competencia: { id: string; nombre: string } | null;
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
  let competencia = nodo.competencia_id ? nodo.competencia : null;
  let padreId = nodo.entregable_padre_id;
  while (padreId && !vistos.has(padreId)) {
    vistos.add(padreId);
    const padre = porId.get(padreId);
    if (!padre) {
      break;
    }
    ancestros.push(padre);
    competencia = competencia ?? (padre.competencia_id ? padre.competencia : null);
    padreId = padre.entregable_padre_id;
  }
  return { competencia, ancestros };
}
