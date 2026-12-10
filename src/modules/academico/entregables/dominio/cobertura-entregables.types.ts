import type { estado_entregable } from '@prisma/client';

/**
 * @fileoverview Definiciones de tipos e interfaces para el contrato de cobertura de entregables.
 * @author Claudia Fernanda Chauca Polanco (A2) / Generación Dorada
 * @date 01/11/2026
 * @description Define las estructuras para consultar qué competencias exigibles cuentan con
 * hojas evaluables y la fecha verificable de evaluación por asignación y periodo académico.
 */

export type EstadoConfiguracionCompetencias = 'CONFIGURADA' | 'NO_EVALUABLE' | 'INCOMPLETA';

/** Representación mínima de una competencia exigible en el marco del periodo. */
export interface CompetenciaExigibleItem {
  id: string;
  nombre: string;
}

/**
 * Representa un entregable hoja evaluable (nodo terminal vigente sin hijos vigentes).
 * Incluye la competencia (directa o heredada; si evalúa varias, hay una fila por competencia) y la fecha verificable de evaluación para resolver
 * exoneraciones temporales parciales (PV-05).
 */
export interface HojaEvaluableItem {
  id: string;
  titulo: string;
  estado: estado_entregable;
  competenciaId: string;
  competencia: string;
  entregablePadreId: string | null;
  pesoComponente: number;
  /** Fecha límite de evaluación propia o heredada del padre más cercano. */
  fechaEvaluacion: Date | null;
  /** Indica si cuenta con fecha verificable de evaluación para resolver exoneraciones temporales. */
  tieneFechaVerificable: boolean;
}

/** Parámetros de entrada para el servicio de cobertura de entregables. */
export interface ParametrosConsultaCobertura {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  /** Competencias exigibles previamente obtenidas; si se omiten, el servicio las consulta. */
  competenciasExigibles?: CompetenciaExigibleItem[];
}

/**
 * Respuesta estructurada del contrato de cobertura reutilizable de A2.
 * Informa qué competencias exigibles tienen hojas evaluables y cuáles faltan en el bimestre.
 */
export interface CoberturaEntregablesRespuesta {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  esEvaluable: boolean;
  estadoConfiguracion: EstadoConfiguracionCompetencias;
  todasLasCompetenciasCubiertas: boolean;
  competenciasExigibles: CompetenciaExigibleItem[];
  competenciasCubiertas: CompetenciaExigibleItem[];
  competenciasFaltantes: CompetenciaExigibleItem[];
  hojas: HojaEvaluableItem[];
  totalExigibles: number;
  totalCubiertas: number;
  totalFaltantes: number;
  totalHojas: number;
  observaciones: string[];
}
