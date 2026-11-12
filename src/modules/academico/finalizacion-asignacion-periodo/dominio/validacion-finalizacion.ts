import type {
  CoberturaHojas,
  ConsultaCompetenciasExigibles,
  EstadoConfiguracionCompetencias,
  EstadoResultadoCompetencia,
  ResultadoEstudianteCompetencia,
} from './puertos-finalizacion.js';

/**
 * Reglas de dominio para decidir si un docente puede finalizar su curso en un bimestre
 * (RC-CIE-01, RC-CAL-03 a RC-CAL-06). Son funciones puras: no consultan la base de datos ni
 * clasifican notas; solo deciden a partir de lo que entregan A1 (PV-04), A2 (cobertura) y los
 * resultados oficiales de A3, que ya incluyen las exoneraciones de PV-05.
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

  // Una competencia sin hojas ya tiene su motivo; no se repite por cada estudiante.
  const sinHojas = new Set((cobertura?.competenciasSinHojas ?? []).map((c) => c.id));
  for (const resultado of resultados) {
    if (!sinHojas.has(resultado.competenciaId)) {
      motivos.push(...motivosDelResultado(resultado));
    }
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
  if (resultado.estado === 'PENDIENTE' && resultado.hojasPendientes.length === 0) {
    return [
      {
        codigo: CodigoBloqueoFinalizacion.NOTA_PENDIENTE,
        estudiante: resultado.estudiante,
        competencia: resultado.competencia,
        mensaje:
          `${resultado.estudiante} no tiene resultado oficial o tiene un empate bimodal sin resolver en "${resultado.competencia}". ` +
          'Debe resolver el empate y validar la competencia en la fase colegiada antes de finalizar el curso.',
      },
    ];
  }
  if (resultado.estado === 'PENDIENTE') {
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
