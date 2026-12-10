import { alcance_exoneracion } from '@prisma/client';
import type { CoberturaExoneracionRespuesta } from './exoneracion.types.js';

/** Autorización vigente (estado AUTORIZADA) de una matrícula en el área del curso. */
export interface AutorizacionExoneracion {
  id: string;
  alcance: alcance_exoneracion;
  competencia_id: string | null;
  entregable_id: string | null;
  fecha_inicio: Date;
  fecha_fin: Date | null;
}

/**
 * Hoja evaluada: su propio id y los de sus ancestros (una autorización ENTREGABLE sobre un
 * padre cubre sus hojas) y la competencia efectiva, propia o heredada del ancestro más cercano.
 */
export interface ObjetivoCobertura {
  entregableIds: string[];
  competenciaId: string | null;
  fechaInicio: Date;
  fechaFin: Date;
}

/**
 * Regla única de PV-05 para decidir si una autorización cubre una hoja en un periodo.
 * Considera los tres alcances: AREA (toda el área), COMPETENCIA (competencia efectiva de la
 * hoja) y ENTREGABLE (la hoja o uno de sus ancestros).
 * - APLICA: una autorización aplicable cubre todo el periodo.
 * - NO_VERIFICABLE: solo hay autorizaciones parciales; sin fecha de evaluación no se puede
 *   saber si la hoja quedó dentro, así que no cuenta como exoneración válida.
 * - NO_APLICA: no hay autorización aplicable que se cruce con el periodo.
 *
 * @author Sergio Ingunza (A4), sobre la regla original de PV-05
 * @since 2026-11-01
 */
export function resolverCoberturaExoneracion(
  autorizadas: AutorizacionExoneracion[],
  objetivo: ObjetivoCobertura,
): CoberturaExoneracionRespuesta {
  const aplicables = autorizadas
    .filter((autorizacion) => aplicaAlObjetivo(autorizacion, objetivo))
    .sort((a, b) => b.fecha_inicio.getTime() - a.fecha_inicio.getTime());

  const completa = aplicables.find(
    (autorizacion) =>
      autorizacion.fecha_inicio <= objetivo.fechaInicio &&
      (!autorizacion.fecha_fin || autorizacion.fecha_fin >= objetivo.fechaFin),
  );
  if (completa) {
    return cobertura('APLICA', 'Existe una autorización vigente para todo el período', completa);
  }
  const parcial = aplicables.find(
    (autorizacion) =>
      autorizacion.fecha_inicio <= objetivo.fechaFin &&
      (!autorizacion.fecha_fin || autorizacion.fecha_fin >= objetivo.fechaInicio),
  );
  if (parcial) {
    return cobertura(
      'NO_VERIFICABLE',
      'La autorización es parcial y falta fecha de evaluación',
      parcial,
    );
  }
  return cobertura('NO_APLICA', 'No existe una autorización vigente aplicable', null);
}

/**
 * Cobertura de una hoja que evalúa varias competencias: se exonera solo si todas lo están. Si
 * alguna no tiene autorización, la nota sigue siendo exigible para ella.
 */
export function resolverCoberturaDeCompetencias(
  autorizadas: AutorizacionExoneracion[],
  objetivo: Omit<ObjetivoCobertura, 'competenciaId'>,
  competenciasIds: string[],
): CoberturaExoneracionRespuesta {
  const coberturas = (competenciasIds.length ? competenciasIds : [null]).map((competenciaId) =>
    resolverCoberturaExoneracion(autorizadas, { ...objetivo, competenciaId }),
  );
  return (
    coberturas.find(({ resultado }) => resultado === 'NO_APLICA') ??
    coberturas.find(({ resultado }) => resultado === 'NO_VERIFICABLE') ??
    coberturas[0]
  );
}

/** Cobertura cuando el componente no tiene área: ninguna autorización se puede comprobar. */
export function coberturaSinArea(): CoberturaExoneracionRespuesta {
  return cobertura('NO_VERIFICABLE', 'El componente no tiene área curricular configurada', null);
}

function aplicaAlObjetivo(
  autorizacion: AutorizacionExoneracion,
  objetivo: ObjetivoCobertura,
): boolean {
  if (autorizacion.alcance === alcance_exoneracion.AREA) {
    return true;
  }
  if (autorizacion.alcance === alcance_exoneracion.COMPETENCIA) {
    return (
      objetivo.competenciaId !== null && autorizacion.competencia_id === objetivo.competenciaId
    );
  }
  return (
    autorizacion.entregable_id !== null &&
    objetivo.entregableIds.includes(autorizacion.entregable_id)
  );
}

function cobertura(
  resultado: CoberturaExoneracionRespuesta['resultado'],
  motivo: string,
  registro: AutorizacionExoneracion | null,
): CoberturaExoneracionRespuesta {
  return {
    resultado,
    motivo,
    exoneracionId: registro?.id ?? null,
    alcance: registro?.alcance ?? null,
  };
}
