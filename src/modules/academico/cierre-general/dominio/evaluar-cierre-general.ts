import { estado_asignacion_periodo_enum } from '@prisma/client';

export type ConfiguracionCurricularCierre = 'CONFIGURADA' | 'NO_EVALUABLE' | 'INCOMPLETA';

/** Situación de una asignación de curso frente al cierre general de un bimestre. */
export interface AsignacionCierre {
  asignacionCursoId: string;
  curso: string;
  grado: string;
  seccion: string;
  docente: string;
  configuracion: ConfiguracionCurricularCierre;
  observaciones: string[];
  estadoFinalizacion: estado_asignacion_periodo_enum;
}

export interface FilaCierreGeneral extends AsignacionCierre {
  bloquea: boolean;
  motivo: string | null;
}

export interface EvaluacionCierreGeneral {
  puedeCerrar: boolean;
  asignaciones: FilaCierreGeneral[];
  resumen: {
    total: number;
    finalizadas: number;
    enProceso: number;
    noEvaluables: number;
    incompletas: number;
  };
}

/**
 * Decide si un bimestre puede cerrarse (A5, paso 1): toda asignación evaluable debe estar
 * FINALIZADA, una configuración INCOMPLETA impide el cierre y NO_EVALUABLE no se exige. Sin
 * asignaciones no se cierra, porque no hay nada que respalde el cierre.
 *
 * @author Sergio Ingunza (A4/A5)
 * @since 2026-11-03
 */
export function evaluarCierreGeneral(asignaciones: AsignacionCierre[]): EvaluacionCierreGeneral {
  const filas = asignaciones.map((asignacion): FilaCierreGeneral => {
    if (asignacion.configuracion === 'INCOMPLETA') {
      const detalle = asignacion.observaciones.join('; ');
      return {
        ...asignacion,
        bloquea: true,
        motivo: `Configuración curricular incompleta${detalle ? `: ${detalle}` : ''}`,
      };
    }
    if (asignacion.configuracion === 'NO_EVALUABLE') {
      return { ...asignacion, bloquea: false, motivo: null };
    }
    const finalizada = asignacion.estadoFinalizacion === estado_asignacion_periodo_enum.FINALIZADO;
    return {
      ...asignacion,
      bloquea: !finalizada,
      motivo: finalizada ? null : 'El docente aún no finaliza el curso',
    };
  });
  return {
    puedeCerrar: filas.length > 0 && filas.every((fila) => !fila.bloquea),
    asignaciones: filas,
    resumen: {
      total: filas.length,
      finalizadas: filas.filter(
        (fila) => fila.estadoFinalizacion === estado_asignacion_periodo_enum.FINALIZADO,
      ).length,
      enProceso: filas.filter(
        (fila) =>
          fila.configuracion === 'CONFIGURADA' &&
          fila.estadoFinalizacion === estado_asignacion_periodo_enum.EN_PROCESO,
      ).length,
      noEvaluables: filas.filter((fila) => fila.configuracion === 'NO_EVALUABLE').length,
      incompletas: filas.filter((fila) => fila.configuracion === 'INCOMPLETA').length,
    },
  };
}
