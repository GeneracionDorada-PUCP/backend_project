import type { tipo_registro } from '@prisma/client';
import {
  evidenciaCalificada,
  type EvidenciaEvaluable,
} from '../../consolidacion-notas/dominio/consolidacion-notas.js';
import type { ResultadoCoberturaExoneracion } from '../../exoneraciones/dominio/exoneracion.types.js';

/** Avance de registro de un entregable hoja. */
export interface AvanceHoja {
  /** Estudiantes a los que se les exige nota (no incluye a los exonerados). */
  total: number;
  calificados: number;
  exonerados: number;
  pendientes: number;
  /** Tienen una exoneración que no se puede verificar: no cuentan como exonerados válidos. */
  noVerificables: number;
  /** Matrículas que todavía no resuelven esta hoja (pendientes y no verificables). */
  matriculasIncompletas: string[];
}

/** Avance de registro de un curso completo en un bimestre. */
export interface AvanceCurso {
  entregablesCompletos: number;
  estudiantesCompletos: number;
  registrosCalificados: number;
  registrosExigidos: number;
  exonerados: number;
  porcentaje: number;
}

/**
 * Cuenta el avance de una hoja a partir de sus evidencias y de la cobertura de PV-05. Solo mide
 * cuánto se ha registrado: no calcula promedios ni reemplaza a la consolidación oficial de A3.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-11-03
 */
export function calcularAvanceHoja(
  matriculaIds: string[],
  evidencias: Map<string, EvidenciaEvaluable>,
  coberturaDe: (matriculaId: string) => ResultadoCoberturaExoneracion,
  tipoRegistro: tipo_registro,
): AvanceHoja {
  const avance: AvanceHoja = {
    total: 0,
    calificados: 0,
    exonerados: 0,
    pendientes: 0,
    noVerificables: 0,
    matriculasIncompletas: [],
  };
  for (const matriculaId of matriculaIds) {
    const cobertura = coberturaDe(matriculaId);
    if (cobertura === 'APLICA') {
      avance.exonerados += 1;
      continue;
    }
    avance.total += 1;
    if (cobertura === 'NO_VERIFICABLE') {
      avance.noVerificables += 1;
      avance.matriculasIncompletas.push(matriculaId);
      continue;
    }
    const evidencia = evidencias.get(matriculaId);
    if (evidencia && evidenciaCalificada(evidencia, tipoRegistro)) {
      avance.calificados += 1;
    } else {
      avance.pendientes += 1;
      avance.matriculasIncompletas.push(matriculaId);
    }
  }
  return avance;
}

/** Agrega el avance de las hojas de un curso sin ocultar estudiantes incompletos. */
export function resumirAvanceCurso(avances: AvanceHoja[], matriculaIds: string[]): AvanceCurso {
  const incompletas = new Set(avances.flatMap((avance) => avance.matriculasIncompletas));
  const registrosExigidos = avances.reduce((suma, avance) => suma + avance.total, 0);
  const registrosCalificados = avances.reduce((suma, avance) => suma + avance.calificados, 0);
  return {
    entregablesCompletos: avances.filter((avance) => avance.matriculasIncompletas.length === 0)
      .length,
    estudiantesCompletos: avances.length
      ? matriculaIds.filter((matriculaId) => !incompletas.has(matriculaId)).length
      : 0,
    registrosCalificados,
    registrosExigidos,
    exonerados: avances.reduce((suma, avance) => suma + avance.exonerados, 0),
    porcentaje: registrosExigidos
      ? Math.floor((registrosCalificados * 100) / registrosExigidos)
      : 0,
  };
}
