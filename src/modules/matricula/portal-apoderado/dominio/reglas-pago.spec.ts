import { estado_matricula, estado_obligacion, tipo_pago } from '@prisma/client';
import { diasRestantes, evaluarCobro } from './reglas-pago.js';

const hoy = new Date('2027-02-24');
const cobro = (
  tipoPago: tipo_pago,
  fecha = '2027-02-28',
  estado: estado_obligacion = estado_obligacion.PENDIENTE,
) => ({
  tipoPago,
  estado,
  fechaLimitePago: new Date(fecha),
});

describe('evaluarCobro', () => {
  it('el derecho de matrícula se paga con la orden emitida', () => {
    expect(evaluarCobro(cobro(tipo_pago.MATRICULA), estado_matricula.PENDIENTE, hoy)).toEqual({
      estado: 'PENDIENTE',
      pagable: true,
      motivo: null,
    });
  });

  it('las pensiones esperan a que se pague la matrícula', () => {
    const evaluacion = evaluarCobro(cobro(tipo_pago.PENSION), estado_matricula.PENDIENTE, hoy);
    expect(evaluacion.pagable).toBe(false);
    expect(evaluacion.motivo).toMatch(/derecho de matrícula/);
    expect(evaluarCobro(cobro(tipo_pago.PENSION), estado_matricula.CONFIRMADA, hoy).pagable).toBe(
      true,
    );
  });

  it('una pensión vencida se muestra vencida pero se puede pagar', () => {
    const evaluacion = evaluarCobro(
      cobro(tipo_pago.PENSION, '2027-01-31'),
      estado_matricula.CONFIRMADA,
      hoy,
    );
    expect(evaluacion).toMatchObject({ estado: 'VENCIDO', pagable: true });
  });

  it('una actividad vencida se cierra sin mora', () => {
    expect(
      evaluarCobro(
        cobro(tipo_pago.COBRO_ADICIONAL, '2027-02-01'),
        estado_matricula.CONFIRMADA,
        hoy,
      ),
    ).toMatchObject({ estado: 'NO_PARTICIPANTE', pagable: false });
  });

  it('un cobro pagado no se vuelve a pagar', () => {
    expect(
      evaluarCobro(
        cobro(tipo_pago.MATRICULA, '2027-02-28', estado_obligacion.PAGADO),
        estado_matricula.CONFIRMADA,
        hoy,
      ),
    ).toMatchObject({ estado: 'PAGADO', pagable: false });
  });

  it('un estudiante retirado puede liquidar sus pensiones pendientes', () => {
    expect(
      evaluarCobro(cobro(tipo_pago.PENSION, '2027-02-20'), estado_matricula.RETIRADO, hoy),
    ).toMatchObject({ estado: 'VENCIDO', pagable: true });
  });

  it('a un estudiante retirado ya no le aplican las actividades', () => {
    expect(
      evaluarCobro(cobro(tipo_pago.COBRO_ADICIONAL, '2027-03-20'), estado_matricula.RETIRADO, hoy),
    ).toMatchObject({ estado: 'NO_PARTICIPANTE', pagable: false });
  });
});

describe('diasRestantes', () => {
  it('cuenta los días hasta la fecha límite', () => {
    expect(diasRestantes(new Date('2027-02-28'), hoy)).toBe(4);
    expect(diasRestantes(new Date('2027-02-20'), hoy)).toBe(-4);
  });
});
