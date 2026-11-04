import { Injectable } from '@nestjs/common';
import type { Prisma, estado_entregable } from '@prisma/client';
import type {
  CoberturaHojas,
  CompetenciaExigible,
  HojaEvaluable,
  ValidadorCoberturaHojas,
} from '../dominio/puertos-finalizacion.js';

interface NodoEntregable {
  id: string;
  titulo: string;
  estado: estado_entregable;
  entregable_padre_id: string | null;
  competencia_id: string | null;
}

/**
 * Cobertura de hojas por competencia (contrato de A2, RC-CAL-03). Una hoja es un entregable
 * vigente sin hijos vigentes; su competencia es la propia o la heredada del padre más cercano.
 * Cada competencia exigible necesita al menos una hoja en el bimestre.
 *
 * @author Sergio Ingunza (A4), sobre la versión inicial de Claudia Chauca (A2)
 * @since 2026-10-31
 */
@Injectable()
export class ValidadorCoberturaHojasPrisma implements ValidadorCoberturaHojas {
  async validarCobertura(
    tx: Prisma.TransactionClient,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    competencias: CompetenciaExigible[],
  ): Promise<CoberturaHojas> {
    const nodos: NodoEntregable[] = await tx.entregable.findMany({
      where: {
        asignacion_curso_id: asignacionCursoId,
        periodo_academico_id: periodoAcademicoId,
        fecha_eliminacion: null,
      },
      select: {
        id: true,
        titulo: true,
        estado: true,
        entregable_padre_id: true,
        competencia_id: true,
      },
      orderBy: { fecha_creacion: 'asc' },
    });

    const porId = new Map(nodos.map((nodo) => [nodo.id, nodo]));
    const conHijos = new Set(
      nodos.map((nodo) => nodo.entregable_padre_id).filter((id): id is string => id !== null),
    );
    const exigibles = new Map(competencias.map((competencia) => [competencia.id, competencia]));

    const hojas: HojaEvaluable[] = [];
    for (const nodo of nodos) {
      if (conHijos.has(nodo.id)) {
        continue;
      }
      // Solo contar entregables publicados (no en borrador)
      if (nodo.estado === 'BORRADOR') {
        continue;
      }
      const competenciaId = competenciaHeredada(nodo, porId);
      const competencia = competenciaId ? exigibles.get(competenciaId) : undefined;
      if (!competencia) {
        // Hojas sin competencia exigible (por ejemplo, actividades de seguimiento) no se exigen.
        continue;
      }
      hojas.push({
        id: nodo.id,
        titulo: nodo.titulo,
        estado: nodo.estado,
        competenciaId: competencia.id,
        competencia: competencia.nombre,
      });
    }

    const cubiertas = new Set(hojas.map((hoja) => hoja.competenciaId));
    return {
      hojas,
      competenciasSinHojas: competencias.filter((competencia) => !cubiertas.has(competencia.id)),
    };
  }
}

/** Sube por la jerarquía hasta encontrar una competencia; corta ciclos por seguridad. */
function competenciaHeredada(
  nodo: NodoEntregable,
  porId: Map<string, NodoEntregable>,
): string | null {
  const visitados = new Set<string>();
  let actual: NodoEntregable | undefined = nodo;
  while (actual && !visitados.has(actual.id)) {
    if (actual.competencia_id) {
      return actual.competencia_id;
    }
    visitados.add(actual.id);
    actual = actual.entregable_padre_id ? porId.get(actual.entregable_padre_id) : undefined;
  }
  return null;
}
