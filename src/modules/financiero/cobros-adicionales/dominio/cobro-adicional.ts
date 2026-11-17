import { estado_obligacion } from '@prisma/client';

/**
 * @description Situación de un alumno frente a un cobro adicional (AD-H11): pagó, todavía
 * puede pagar, o no participa porque venció la fecha límite sin pagar (sin mora).
 */
export type EstadoAlumnoCobro = 'PAGADO' | 'PENDIENTE' | 'NO_PARTICIPANTE';

/**
 * @description Totales de un cobro adicional para el listado del administrador
 */
export interface ResumenCobro {
  totalAlumnos: number;
  pagados: number;
  pendientes: number;
  noParticipantes: number;
  montoRecaudado: number;
  montoPorCobrar: number;
}

/**
 * Estado de la obligación de un alumno frente al cobro. Si la fecha límite pasó y no pagó,
 * queda como no participante aunque el cierre automático aún no lo haya persistido.
 *
 * @param estado estado guardado de la obligación
 * @param fechaLimitePago fecha límite del cobro (sin hora, UTC)
 * @param hoy fecha actual (sin hora, UTC)
 */
export function estadoAlumnoCobro(
  estado: estado_obligacion,
  fechaLimitePago: Date,
  hoy: Date,
): EstadoAlumnoCobro {
  if (estado === estado_obligacion.PAGADO) {
    return 'PAGADO';
  }
  if (estado === estado_obligacion.NO_PARTICIPANTE) {
    return 'NO_PARTICIPANTE';
  }
  return fechaLimitePago.getTime() < hoy.getTime() ? 'NO_PARTICIPANTE' : 'PENDIENTE';
}

/**
 * Resume las obligaciones de un cobro: cuántos pagaron, cuántos faltan y cuánto se recaudó
 *
 * @param obligaciones estado y monto de cada obligación del cobro
 * @param fechaLimitePago fecha límite del cobro
 * @param hoy fecha actual
 */
export function resumirCobro(
  obligaciones: { estado: estado_obligacion; montoTotal: number }[],
  fechaLimitePago: Date,
  hoy: Date,
): ResumenCobro {
  const resumen: ResumenCobro = {
    totalAlumnos: obligaciones.length,
    pagados: 0,
    pendientes: 0,
    noParticipantes: 0,
    montoRecaudado: 0,
    montoPorCobrar: 0,
  };
  for (const obligacion of obligaciones) {
    const estado = estadoAlumnoCobro(obligacion.estado, fechaLimitePago, hoy);
    if (estado === 'PAGADO') {
      resumen.pagados += 1;
      resumen.montoRecaudado += obligacion.montoTotal;
    } else if (estado === 'PENDIENTE') {
      resumen.pendientes += 1;
      resumen.montoPorCobrar += obligacion.montoTotal;
    } else {
      resumen.noParticipantes += 1;
    }
  }
  resumen.montoRecaudado = Math.round(resumen.montoRecaudado * 100) / 100;
  resumen.montoPorCobrar = Math.round(resumen.montoPorCobrar * 100) / 100;
  return resumen;
}

/**
 * Alumnos a los que se asigna el cobro: todos los de las secciones elegidas menos los que el
 * administrador deseleccionó
 *
 * @param candidatas matrículas de las secciones elegidas
 * @param excluidas matrículas deseleccionadas
 */
export function seleccionarMatriculas(candidatas: string[], excluidas: string[]): string[] {
  const fuera = new Set(excluidas);
  return [...new Set(candidatas)].filter((id) => !fuera.has(id));
}
