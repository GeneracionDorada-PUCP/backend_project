import { estado_evidencia, tipo_registro } from '@prisma/client';
import type { ResultadoCoberturaExoneracion } from '../../exoneraciones/dominio/exoneracion.types.js';
import type {
  CoberturaHojas,
  ConsultaCompetenciasExigibles,
  EstadoConfiguracionCompetencias,
  EstadoResultadoCompetencia,
  HojaEvaluable,
  HojaNoVerificable,
  HojaPendiente,
  ResultadoEstudianteCompetencia,
} from './puertos-finalizacion.js';

/**
 * Reglas de dominio para decidir si un docente puede finalizar su curso en un bimestre
 * (RC-CIE-01, RC-CAL-03 a RC-CAL-06). Son funciones puras: no consultan la base de datos ni
 * calculan promedios; solo deciden completitud a partir de lo que entregan A1, A2, A3 y PV-05.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-10-31
 */

export enum CodigoBloqueoFinalizacion {
  CONFIGURACION_INCOMPLETA = 'CONFIGURACION_INCOMPLETA',
  COMPETENCIA_SIN_HOJAS = 'COMPETENCIA_SIN_HOJAS',
  NOTA_PENDIENTE = 'NOTA_PENDIENTE',
  EXONERACION_NO_VERIFICABLE = 'EXONERACION_NO_VERIFICABLE',
}

/** Código del error HTTP cuando la finalización se rechaza por motivos académicos. */
export const CODIGO_FINALIZACION_BLOQUEADA = 'FINALIZACION_BLOQUEADA';

export interface MotivoBloqueoFinalizacion {
  codigo: CodigoBloqueoFinalizacion;
  mensaje: string;
  competencia?: string;
  estudiante?: string;
  hojas?: string[];
}

export interface ResumenValidacionFinalizacion {
  estudiantes: number;
  competencias: number;
  resultados: number;
  calificados: number;
  exonerados: number;
  pendientes: number;
  noVerificables: number;
}

export interface ResultadoValidacionFinalizacion {
  puedeFinalizar: boolean;
  esEvaluable: boolean;
  estadoConfiguracion: EstadoConfiguracionCompetencias;
  motivos: MotivoBloqueoFinalizacion[];
  resumen: ResumenValidacionFinalizacion;
}

/** Evidencia mínima de un estudiante en una hoja. */
export interface EvidenciaRegistrada {
  estado: estado_evidencia;
  notaOriginal: unknown;
  nivelLogroId: string | null;
}

/** Hoja de una competencia vista para un estudiante: su evidencia y la cobertura PV-05. */
export interface HojaDelEstudiante {
  hoja: HojaEvaluable;
  evidencia: EvidenciaRegistrada | null;
  cobertura: ResultadoCoberturaExoneracion;
  motivoCobertura: string;
}

/**
 * Una evidencia cuenta como calificada solo si guarda el valor del régimen del año: nota 0–20
 * en CUANTITATIVO o nivel de logro en CUALITATIVO. Un estado CALIFICADA sin valor es pendiente.
 */
export function estaCalificada(
  evidencia: EvidenciaRegistrada | null,
  tipoRegistro: tipo_registro,
): boolean {
  if (!evidencia || evidencia.estado !== estado_evidencia.CALIFICADA) {
    return false;
  }
  if (tipoRegistro === tipo_registro.CUANTITATIVO) {
    return evidencia.notaOriginal !== null && evidencia.notaOriginal !== undefined;
  }
  return evidencia.nivelLogroId !== null;
}

/**
 * Clasifica el resultado de un estudiante en una competencia con los mismos estados de A3:
 * - una cobertura APLICA excluye la hoja (no se exige nota);
 * - una cobertura NO_VERIFICABLE no es una exoneración válida y deja el resultado NO_VERIFICABLE;
 * - si todas las hojas están exoneradas, el resultado es EXONERADO_SIN_NOTA, nunca C ni cero;
 * - una hoja exigida sin nota deja el resultado PENDIENTE.
 */
export function clasificarResultadoEstudiante(
  hojas: HojaDelEstudiante[],
  tipoRegistro: tipo_registro,
): {
  estado: EstadoResultadoCompetencia;
  hojasPendientes: HojaPendiente[];
  hojasNoVerificables: HojaNoVerificable[];
} {
  const hojasNoVerificables: HojaNoVerificable[] = [];
  const hojasPendientes: HojaPendiente[] = [];
  let hojasExigidas = 0;

  for (const item of hojas) {
    if (item.cobertura === 'APLICA') {
      continue;
    }
    if (item.cobertura === 'NO_VERIFICABLE') {
      hojasNoVerificables.push({
        id: item.hoja.id,
        titulo: item.hoja.titulo,
        motivo: item.motivoCobertura,
      });
      continue;
    }
    hojasExigidas += 1;
    if (!estaCalificada(item.evidencia, tipoRegistro)) {
      hojasPendientes.push({
        id: item.hoja.id,
        titulo: item.hoja.titulo,
        estado: item.hoja.estado,
      });
    }
  }

  let estado: EstadoResultadoCompetencia = 'CALIFICADO';
  if (hojasNoVerificables.length > 0) {
    estado = 'NO_VERIFICABLE';
  } else if (hojas.length > 0 && hojasExigidas === 0) {
    estado = 'EXONERADO_SIN_NOTA';
  } else if (hojasPendientes.length > 0 || hojas.length === 0) {
    estado = 'PENDIENTE';
  }
  return { estado, hojasPendientes, hojasNoVerificables };
}

/**
 * Decide si la asignación puede finalizarse y arma los motivos de bloqueo con mensajes para el
 * docente. NO_EVALUABLE no exige hojas ni notas por competencia (PV-04).
 */
export function evaluarFinalizacion(
  configuracion: ConsultaCompetenciasExigibles,
  cobertura: CoberturaHojas | null,
  resultados: ResultadoEstudianteCompetencia[],
): ResultadoValidacionFinalizacion {
  const motivos: MotivoBloqueoFinalizacion[] = [];

  if (configuracion.estadoConfiguracion === 'INCOMPLETA') {
    const faltante = configuracion.observaciones.length
      ? configuracion.observaciones.join('; ')
      : 'El curso no tiene competencias exigibles configuradas';
    motivos.push({
      codigo: CodigoBloqueoFinalizacion.CONFIGURACION_INCOMPLETA,
      mensaje:
        `La configuración curricular del curso está incompleta: ${faltante}. ` +
        'Solicita a Administración que complete las competencias del curso antes de finalizar.',
    });
  }

  for (const competencia of cobertura?.competenciasSinHojas ?? []) {
    motivos.push({
      codigo: CodigoBloqueoFinalizacion.COMPETENCIA_SIN_HOJAS,
      competencia: competencia.nombre,
      mensaje:
        `La competencia "${competencia.nombre}" no tiene entregables hoja asociados en este ` +
        'bimestre. Agrega al menos uno antes de finalizar el curso.',
    });
  }

  for (const resultado of resultados) {
    motivos.push(...motivosDelResultado(resultado));
  }

  return {
    puedeFinalizar: motivos.length === 0,
    esEvaluable: configuracion.esEvaluable,
    estadoConfiguracion: configuracion.estadoConfiguracion,
    motivos,
    resumen: resumir(configuracion, resultados),
  };
}

function motivosDelResultado(
  resultado: ResultadoEstudianteCompetencia,
): MotivoBloqueoFinalizacion[] {
  if (resultado.estado === 'NO_VERIFICABLE') {
    return [
      {
        codigo: CodigoBloqueoFinalizacion.EXONERACION_NO_VERIFICABLE,
        estudiante: resultado.estudiante,
        competencia: resultado.competencia,
        hojas: resultado.hojasNoVerificables.map((hoja) => hoja.titulo),
        mensaje:
          `${resultado.estudiante} tiene una exoneración que no se puede verificar en ` +
          `"${resultado.competencia}" (${describirHojas(resultado.hojasNoVerificables)}). ` +
          'No cuenta como exoneración válida: regularízala en Matrícula o registra la nota.',
      },
    ];
  }
  if (resultado.estado === 'PENDIENTE' && resultado.hojasPendientes.length > 0) {
    return [
      {
        codigo: CodigoBloqueoFinalizacion.NOTA_PENDIENTE,
        estudiante: resultado.estudiante,
        competencia: resultado.competencia,
        hojas: resultado.hojasPendientes.map((hoja) => hoja.titulo),
        mensaje:
          `${resultado.estudiante} tiene notas pendientes en "${resultado.competencia}": ` +
          `${describirHojas(resultado.hojasPendientes)}.`,
      },
    ];
  }
  return [];
}

function describirHojas(hojas: Array<{ titulo: string; estado?: string }>): string {
  return hojas
    .map((hoja) =>
      hoja.estado === 'BORRADOR'
        ? `"${hoja.titulo}" (en borrador, habilítala)`
        : `"${hoja.titulo}"`,
    )
    .join(', ');
}

function resumir(
  configuracion: ConsultaCompetenciasExigibles,
  resultados: ResultadoEstudianteCompetencia[],
): ResumenValidacionFinalizacion {
  const contar = (estado: EstadoResultadoCompetencia): number =>
    resultados.filter((resultado) => resultado.estado === estado).length;
  return {
    estudiantes: new Set(resultados.map((resultado) => resultado.matriculaId)).size,
    competencias: configuracion.competencias.length,
    resultados: resultados.length,
    calificados: contar('CALIFICADO'),
    exonerados: contar('EXONERADO_SIN_NOTA'),
    pendientes: contar('PENDIENTE'),
    noVerificables: contar('NO_VERIFICABLE'),
  };
}
