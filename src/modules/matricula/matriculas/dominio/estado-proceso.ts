import { estado_matricula } from '@prisma/client';

/**
 * @description Etapa en la que se encuentra el proceso de matrícula de un estudiante.
 *
 * La tabla `matricula` solo guarda PENDIENTE, CONFIRMADA o ANULADA; las etapas intermedias del
 * proceso se deducen de los datos que ya existen, sin cambiar el esquema de la BD:
 *
 * - SIN_INICIAR: el estudiante puede continuar, pero la familia aún no inicia la matrícula.
 * - OBSERVADA: el administrador devolvió la ficha con observaciones (fecha_conformidad vacía).
 * - PENDIENTE_VALIDACION: la familia envió la ficha (fecha_conformidad) y falta la aprobación.
 * - PENDIENTE_PAGO: el administrador aprobó y se emitió la orden de pago (hay obligaciones).
 * - MATRICULADO: se pagó el derecho de matrícula (CONFIRMADA).
 * - ANULADA: la matrícula fue anulada.
 * - RETIRADO: el estudiante se retiró del colegio; no continúa al año siguiente (AD-H01).
 */
export enum EstadoProcesoMatricula {
  SIN_INICIAR = 'SIN_INICIAR',
  OBSERVADA = 'OBSERVADA',
  PENDIENTE_VALIDACION = 'PENDIENTE_VALIDACION',
  PENDIENTE_PAGO = 'PENDIENTE_PAGO',
  MATRICULADO = 'MATRICULADO',
  ANULADA = 'ANULADA',
  RETIRADO = 'RETIRADO',
}

/**
 * @description Forma en que el estudiante llega a la matrícula del año: continúa desde el año
 * anterior (AD-H01) o ingresa como estudiante nuevo (AD-H02)
 */
export enum TipoSolicitudMatricula {
  CONTINUIDAD = 'CONTINUIDAD',
  ADMISION = 'ADMISION',
}

/**
 * @description Datos mínimos de una matrícula para deducir su etapa
 */
export interface DatosEstadoMatricula {
  estado: estado_matricula;
  fechaConformidad: Date | null;
  cantidadObligaciones: number;
}

/**
 * Deduce la etapa del proceso a partir de la matrícula del año. Si el estudiante todavía no
 * tiene matrícula en el año, la etapa es SIN_INICIAR.
 *
 * @param matricula matrícula del año del proceso, o null si aún no existe
 * @returns la etapa del proceso de matrícula
 */
export function determinarEstadoProceso(
  params: {
    estado: estado_matricula;
    fechaConformidad: Date | null;
    cantidadObligaciones: number;
    ultimaDecisionTipo?: string | null;
  } | null,
): EstadoProcesoMatricula {
  if (!params) {
    return EstadoProcesoMatricula.SIN_INICIAR;
  }

  if (params.estado === estado_matricula.ANULADA) {
    return EstadoProcesoMatricula.ANULADA;
  }

  if (params.estado === estado_matricula.RETIRADO) {
    return EstadoProcesoMatricula.RETIRADO;
  }

  if (params.estado === estado_matricula.CONFIRMADA) {
    return EstadoProcesoMatricula.MATRICULADO;
  }

  if (params.cantidadObligaciones > 0) {
    return EstadoProcesoMatricula.PENDIENTE_PAGO;
  }

  if (params.fechaConformidad) {
    return EstadoProcesoMatricula.PENDIENTE_VALIDACION;
  }

  // SOLO si hay una decisión explícitamente marcada como 'OBSERVADA'
  if (params.ultimaDecisionTipo === 'OBSERVADA') {
    return EstadoProcesoMatricula.OBSERVADA;
  }

  // Por defecto, si no tiene fecha de conformidad ni obligaciones, es un proceso SIN_INICIAR
  return EstadoProcesoMatricula.SIN_INICIAR;
}

/**
 * Etapas en las que la familia puede (re)enviar la ficha de matrícula
 */
export const ESTADOS_EDITABLES_POR_FAMILIA: EstadoProcesoMatricula[] = [
  EstadoProcesoMatricula.SIN_INICIAR,
  EstadoProcesoMatricula.OBSERVADA,
];
