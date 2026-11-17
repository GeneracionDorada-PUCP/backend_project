import { describe, expect, it } from 'vitest';
import { estado_obligacion, tipo_pago } from '@prisma/client';
import {
  calcularImportesReporte,
  estadoEnReporte,
  situacionFinanciera,
  totalizar,
  type ObligacionReportable,
} from './reporte-pagos.js';

const hoy = new Date('2026-11-15');
const configuracion = { aplicaMora: true, porcentajeMora: 2, diasGracia: 5 };

const obligacion = (
  tipoPago: tipo_pago,
  fecha: string,
  estado: estado_obligacion = estado_obligacion.PENDIENTE,
  montoBase = 420,
): ObligacionReportable => ({
  tipoPago,
  estado,
  fechaLimitePago: new Date(fecha),
  montoBase,
  descuento: 0,
  mora: 0,
  montoTotal: montoBase,
});

describe('estadoEnReporte (AD-H12)', () => {
  it('una pensión pendiente con fecha pasada se reporta vencida', () => {
    expect(estadoEnReporte(obligacion(tipo_pago.PENSION, '2026-10-28'), hoy)).toBe('VENCIDO');
  });

  it('una pensión dentro del plazo se reporta pendiente', () => {
    expect(estadoEnReporte(obligacion(tipo_pago.PENSION, '2026-11-28'), hoy)).toBe('PENDIENTE');
  });

  it('una actividad vencida sin pago no es deuda: no participante', () => {
    expect(estadoEnReporte(obligacion(tipo_pago.COBRO_ADICIONAL, '2026-11-01'), hoy)).toBe(
      'NO_PARTICIPANTE',
    );
  });
});

describe('calcularImportesReporte', () => {
  it('recalcula la mora de una pensión vencida pasada la gracia', () => {
    // 18 días vencida - 5 de gracia = 13 días; 420 * 2 % * 13/30 = 3.64
    const importes = calcularImportesReporte(
      obligacion(tipo_pago.PENSION, '2026-10-28'),
      configuracion,
      hoy,
    );
    expect(importes).toEqual({ estado: 'VENCIDO', mora: 3.64, montoTotal: 423.64 });
  });

  it('las actividades nunca generan mora', () => {
    const importes = calcularImportesReporte(
      obligacion(tipo_pago.COBRO_ADICIONAL, '2026-10-01', estado_obligacion.PENDIENTE, 50),
      configuracion,
      hoy,
    );
    expect(importes.mora).toBe(0);
  });
});

describe('totalizar y situacionFinanciera', () => {
  const totales = totalizar([
    { estado: 'PAGADO', mora: 0, montoTotal: 300 },
    { estado: 'PENDIENTE', mora: 0, montoTotal: 420 },
    { estado: 'VENCIDO', mora: 3.64, montoTotal: 423.64 },
    { estado: 'NO_PARTICIPANTE', mora: 0, montoTotal: 50 },
  ]);

  it('separa recaudado, pendiente y vencido sin contar a los no participantes', () => {
    expect(totales).toMatchObject({
      cantidad: 4,
      montoEmitido: 1143.64,
      montoRecaudado: 300,
      montoPendiente: 420,
      montoVencido: 423.64,
      moraTotal: 3.64,
      cantidadNoParticipantes: 1,
    });
  });

  it('un estudiante con cuotas vencidas tiene deuda vencida', () => {
    expect(situacionFinanciera(totales)).toBe('CON_DEUDA_VENCIDA');
    expect(situacionFinanciera({ cantidadVencidas: 0, cantidadPendientes: 2 })).toBe('POR_PAGAR');
    expect(situacionFinanciera({ cantidadVencidas: 0, cantidadPendientes: 0 })).toBe('AL_DIA');
  });
});
