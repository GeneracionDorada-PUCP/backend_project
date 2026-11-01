import type { Prisma, estado_entregable } from '@prisma/client';

/**
 * Puertos que consume la finalización de una asignación por periodo (PV-02 / AC-H25).
 * Cada puerto representa el contrato de otro responsable del módulo Académico, para que A4
 * valide con sus datos sin volver a calcular promedios ni crear una segunda consolidación.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-10-31
 */

export type EstadoConfiguracionCompetencias = 'CONFIGURADA' | 'NO_EVALUABLE' | 'INCOMPLETA';

export interface CompetenciaExigible {
  id: string;
  nombre: string;
}

/** Respuesta del contrato PV-04 (A1): competencias exigibles de la asignación. */
export interface ConsultaCompetenciasExigibles {
  estadoConfiguracion: EstadoConfiguracionCompetencias;
  esEvaluable: boolean;
  competencias: CompetenciaExigible[];
  observaciones: string[];
}

/** Hoja de entregable del periodo con su competencia, propia o heredada del padre. */
export interface HojaEvaluable {
  id: string;
  titulo: string;
  estado: estado_entregable;
  competenciaId: string;
  competencia: string;
  fechaEvaluacion?: Date | null;
  tieneFechaVerificable?: boolean;
}

/** Respuesta de la cobertura de hojas (A2) para las competencias exigibles. */
export interface CoberturaHojas {
  hojas: HojaEvaluable[];
  competenciasSinHojas: CompetenciaExigible[];
}

/**
 * Estado del resultado de un estudiante en una competencia, con los mismos valores que el
 * motor de consolidación de A3 (ConsolidacionNotasService).
 */
export type EstadoResultadoCompetencia =
  'CALIFICADO' | 'PENDIENTE' | 'EXONERADO_SIN_NOTA' | 'NO_VERIFICABLE';

export interface HojaPendiente {
  id: string;
  titulo: string;
  estado: estado_entregable;
}

export interface HojaNoVerificable {
  id: string;
  titulo: string;
  motivo: string;
}

export interface ResultadoEstudianteCompetencia {
  matriculaId: string;
  estudiante: string;
  competenciaId: string;
  competencia: string;
  estado: EstadoResultadoCompetencia;
  hojasPendientes: HojaPendiente[];
  hojasNoVerificables: HojaNoVerificable[];
}

export interface ContextoResultados {
  asignacionCursoId: string;
  periodoAcademicoId: string;
}

/** Resultados oficiales de A3 para la asignación y el periodo, leídos dentro de la transacción. */
export interface ResultadosOficiales {
  resultados: ResultadoEstudianteCompetencia[];
  /**
   * Persiste como oficiales exactamente estos resultados (A3), en la misma transacción en la
   * que se validaron, para que lo FINALIZADO coincida con lo guardado.
   */
  registrarComoOficiales(): Promise<void>;
}

export const PROVEEDOR_COMPETENCIAS_EXIGIBLES = 'PROVEEDOR_COMPETENCIAS_EXIGIBLES';
export const VALIDADOR_COBERTURA_HOJAS = 'VALIDADOR_COBERTURA_HOJAS';
export const PROVEEDOR_RESULTADOS_COMPETENCIA = 'PROVEEDOR_RESULTADOS_COMPETENCIA';

/** Contrato PV-04 (A1). */
export interface ProveedorCompetenciasExigibles {
  consultar(asignacionCursoId: string): Promise<ConsultaCompetenciasExigibles>;
}

/** Contrato de cobertura de hojas por competencia (A2). */
export interface ValidadorCoberturaHojas {
  validarCobertura(
    tx: Prisma.TransactionClient,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    competencias: CompetenciaExigible[],
  ): Promise<CoberturaHojas>;
}

/**
 * Contrato de resultados por estudiante y competencia: lo implementa el servicio oficial de A3
 * (ConsolidacionNotasService), que ya aplica las exoneraciones de PV-05.
 */
export interface ProveedorResultadosCompetencia {
  consultarResultados(
    tx: Prisma.TransactionClient,
    contexto: ContextoResultados,
  ): Promise<ResultadosOficiales>;
}
