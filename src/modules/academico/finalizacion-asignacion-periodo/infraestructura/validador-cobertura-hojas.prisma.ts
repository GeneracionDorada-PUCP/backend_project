import { Injectable } from '@nestjs/common';
import type { Prisma, estado_entregable } from '@prisma/client';
import {
  SELECCION_COMPETENCIAS_ADICIONALES,
  competenciasEfectivas,
  type NodoConCompetencias,
} from '../../entregables/dominio/competencias-entregable.js';
import type {
  CoberturaHojas,
  CompetenciaExigible,
  HojaEvaluable,
  ValidadorCoberturaHojas,
} from '../dominio/puertos-finalizacion.js';

interface NodoEntregable extends NodoConCompetencias {
  id: string;
  titulo: string;
  estado: estado_entregable;
  entregable_padre_id: string | null;
}

/**
 * Cobertura de hojas por competencia (contrato de A2, RC-CAL-03). Una hoja es un entregable
 * vigente sin hijos vigentes; sus competencias son las propias o las heredadas del padre más cercano.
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
        entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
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
      for (const { id } of competenciasEfectivas(nodo, porId)) {
        const competencia = exigibles.get(id);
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
    }

    const cubiertas = new Set(hojas.map((hoja) => hoja.competenciaId));
    return {
      hojas,
      competenciasSinHojas: competencias.filter((competencia) => !cubiertas.has(competencia.id)),
    };
  }
}
