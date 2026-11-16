import { estado_matricula, estado_obligacion, tipo_pago } from '@prisma/client';

/**
 * @description Estado de un cobro tal como lo ve la familia. Un cobro pendiente cuya fecha
 * límite ya pasó se muestra como VENCIDO aunque el proceso de mora (AD-H10) aún no lo marque.
 */
export type EstadoCobroVisible = 'PENDIENTE' | 'PAGADO' | 'VENCIDO' | 'NO_PARTICIPANTE';

/**
 * @description Resultado de evaluar si la familia puede pagar un cobro en línea
 */
export interface EvaluacionCobro {
  estado: EstadoCobroVisible;
  pagable: boolean;
  /** Motivo por el que no se puede pagar, en lenguaje del usuario. */
  motivo: string | null;
}

/**
 * @description Datos del cobro necesarios para evaluarlo
 */
export interface CobroEvaluable {
  tipoPago: tipo_pago;
  estado: estado_obligacion;
  fechaLimitePago: Date;
}

/**
 * Decide cómo se muestra un cobro y si se puede pagar en línea:
 *
 * - El derecho de matrícula se paga cuando la ficha fue aprobada (existe la orden de pago).
 * - Las pensiones se pagan cuando el estudiante ya está matriculado (derecho de matrícula pagado).
 * - Los cobros adicionales se cierran al vencer su fecha límite, sin mora (AD-H09).
 *
 * @param cobro obligación de pago
 * @param estadoMatricula estado de la matrícula a la que pertenece el cobro
 * @param hoy fecha actual sin hora (UTC)
 */
export function evaluarCobro(
  cobro: CobroEvaluable,
  estadoMatricula: estado_matricula,
  hoy: Date,
): EvaluacionCobro {
  if (cobro.estado === estado_obligacion.PAGADO) {
    return { estado: 'PAGADO', pagable: false, motivo: 'Este cobro ya fue pagado' };
  }
  if (cobro.estado === estado_obligacion.NO_PARTICIPANTE) {
    return {
      estado: 'NO_PARTICIPANTE',
      pagable: false,
      motivo: 'Este cobro no aplica a su representado',
    };
  }

  const vencido =
    cobro.estado === estado_obligacion.VENCIDO || cobro.fechaLimitePago.getTime() < hoy.getTime();
  const estado: EstadoCobroVisible = vencido ? 'VENCIDO' : 'PENDIENTE';

  if (estadoMatricula === estado_matricula.ANULADA) {
    return { estado, pagable: false, motivo: 'La matrícula fue anulada' };
  }
  if (estadoMatricula === estado_matricula.RETIRADO) {
    // Las deudas anteriores al retiro se pueden liquidar; las actividades ya no aplican
    if (cobro.tipoPago === tipo_pago.COBRO_ADICIONAL) {
      return {
        estado: 'NO_PARTICIPANTE',
        pagable: false,
        motivo: 'El estudiante fue retirado; esta actividad ya no aplica',
      };
    }
    return { estado, pagable: true, motivo: null };
  }
  if (cobro.tipoPago === tipo_pago.MATRICULA) {
    return { estado, pagable: true, motivo: null };
  }
  if (estadoMatricula !== estado_matricula.CONFIRMADA) {
    return { estado, pagable: false, motivo: 'Primero pague el derecho de matrícula' };
  }
  if (cobro.tipoPago === tipo_pago.COBRO_ADICIONAL && vencido) {
    return {
      estado: 'NO_PARTICIPANTE',
      pagable: false,
      motivo: 'La fecha límite venció; el pago de esta actividad está cerrado',
    };
  }
  return { estado, pagable: true, motivo: null };
}

/**
 * Días que faltan para la fecha límite (negativo si ya venció)
 *
 * @param fechaLimite fecha límite sin hora (UTC)
 * @param hoy fecha actual sin hora (UTC)
 */
export function diasRestantes(fechaLimite: Date, hoy: Date): number {
  return Math.round((fechaLimite.getTime() - hoy.getTime()) / 86_400_000);
}

export interface ConfiguracionMora {
  aplicaMora: boolean;
  porcentajeMora: number;
  diasGracia: number;
}

export function calcularMoraPension(
  cobro: {
    tipoPago: tipo_pago;
    estado: estado_obligacion;
    fechaLimitePago: Date;
    montoBase: number;
    descuento: number;
  },
  configuracion: ConfiguracionMora | null,
  hoy: Date,
): number {
  // Si el año escolar no aplica mora
  if (!configuracion?.aplicaMora) {
    return 0;
  }

  // La mora solo corresponde a pensiones
  if (cobro.tipoPago !== tipo_pago.PENSION) {
    return 0;
  }

  // No recalcular obligaciones cerradas
  if (
    cobro.estado === estado_obligacion.PAGADO ||
    cobro.estado === estado_obligacion.NO_PARTICIPANTE
  ) {
    return 0;
  }

  // Calcular días transcurridos desde el vencimiento
  const diasVencidos = -diasRestantes(cobro.fechaLimitePago, hoy);

  // Descontar los días de gracia
  const diasMora = Math.max(0, diasVencidos - configuracion.diasGracia);

  // Si no ha superado los días de gracia
  if (diasMora === 0) {
    return 0;
  }

  // Monto de la pensión después del descuento
  const montoNeto = Math.max(0, cobro.montoBase - cobro.descuento);

  // Porcentaje configurado como tasa mensual
  const tasaMensual = configuracion.porcentajeMora / 100;

  // Interés simple, proporcional a días,
  // usando meses convencionales de 30 días
  const mora = montoNeto * tasaMensual * (diasMora / 30);

  // Redondear a dos decimales
  return Math.round(mora * 100) / 100;
}
