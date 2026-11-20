import { describe, expect, it } from 'vitest';
import { tipo_pago } from '@prisma/client';
import { resumirCuentaHijo, type CobroResumible } from './resumen-apoderado.js';

const cobro = (
  id: string,
  tipoPago: tipo_pago,
  fecha: string,
  estado: CobroResumible['estado'],
  montoTotal: number,
  pagable = true,
): CobroResumible => ({
  id,
  concepto: id,
  tipoPago,
  montoTotal,
  fechaLimitePago: new Date(fecha),
  estado,
  pagable,
});

describe('resumirCuentaHijo (AD-H07)', () => {
  it('suma lo pendiente y lo vencido y elige el pago más urgente', () => {
    const resumen = resumirCuentaHijo([
      cobro('marzo', tipo_pago.PENSION, '2026-03-28', 'PAGADO', 420, false),
      cobro('octubre', tipo_pago.PENSION, '2026-10-28', 'VENCIDO', 423.64),
      cobro('noviembre', tipo_pago.PENSION, '2026-11-28', 'PENDIENTE', 420),
      cobro('paseo', tipo_pago.COBRO_ADICIONAL, '2026-11-20', 'PENDIENTE', 35),
    ]);
    expect(resumen).toEqual({
      cantidadPendientes: 2,
      montoPendiente: 455,
      cantidadVencidas: 1,
      montoVencido: 423.64,
      actividadesPendientes: 1,
      proximoPago: {
        obligacionId: 'octubre',
        concepto: 'octubre',
        fechaLimitePago: new Date('2026-10-28'),
        monto: 423.64,
      },
    });
  });

  it('sin cobros por pagar no hay próximo pago', () => {
    expect(resumirCuentaHijo([]).proximoPago).toBeNull();
  });
});
