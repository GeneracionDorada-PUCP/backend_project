import {
  calcularFechaLimiteMatricula,
  calcularProporcionalPrimeraPension,
  generarObligacionesMatricula,
  type TarifasMatricula,
} from './obligaciones-matricula.js';

const TARIFAS: TarifasMatricula = {
  anio: 2027,
  montoMatricula: 350,
  montoPension: 450,
  cronograma: [
    {
      numeroCuota: 2,
      concepto: 'Pensión de abril 2027',
      fechaVencimiento: new Date('2027-04-28'),
    },
    {
      numeroCuota: 1,
      concepto: 'Pensión de marzo 2027',
      fechaVencimiento: new Date('2027-03-28'),
    },
  ],
};

const TARIFAS_2026: TarifasMatricula = {
  ...TARIFAS,
  anio: 2026,
  cronograma: [
    {
      numeroCuota: 1,
      concepto: 'Pensión de octubre 2026',
      fechaVencimiento: new Date('2026-10-27'),
    },
    {
      numeroCuota: 2,
      concepto: 'Pensión de noviembre 2026',
      fechaVencimiento: new Date('2026-11-27'),
    },
    {
      numeroCuota: 3,
      concepto: 'Pensión de diciembre 2026',
      fechaVencimiento: new Date('2026-12-27'),
    },
  ],
};

describe('generarObligacionesMatricula (AD-H02, CF-H05)', () => {
  it('genera matrícula y todas las pensiones; el descuento solo se aplica a las pensiones', () => {
    const obligaciones = generarObligacionesMatricula(
      TARIFAS,
      10,
      new Date('2027-03-01'),
      new Date('2026-11-18'),
    );

    expect(obligaciones).toHaveLength(3);

    expect(obligaciones[0]).toMatchObject({
      concepto: 'Derecho de matrícula 2027',
      tipoPago: 'MATRICULA',
      numeroCuota: null,
      montoBase: 350,
      descuento: 0,
      montoTotal: 350,
    });

    expect(obligaciones.slice(1).map(o => o.numeroCuota)).toEqual([1, 2]);

    expect(obligaciones[1]).toMatchObject({
      tipoPago: 'PENSION',
      montoBase: 450,
      montoTotal: 405,
    });
  });

  it('sin cronograma solo genera la cuota de matrícula', () => {
    const obligaciones = generarObligacionesMatricula(
      { ...TARIFAS, cronograma: [] },
      0,
      new Date('2027-03-01'),
      new Date('2026-11-18'),
    );

    expect(obligaciones).toHaveLength(1);
    expect(obligaciones[0].montoTotal).toBe(350);
  });

  it('no genera pensiones vencidas para una matrícula tardía', () => {
    const obligaciones = generarObligacionesMatricula(
      TARIFAS_2026,
      0,
      new Date('2026-11-25'),
      new Date('2026-11-18'),
    );

    expect(obligaciones).toHaveLength(3);

    expect(
      obligaciones.filter(o => o.tipoPago === 'PENSION')
        .map(o => o.concepto)
    ).toEqual([
      'Pensión de noviembre 2026',
      'Pensión de diciembre 2026',
    ]);
  });

  it('incluye la pensión cuando la matrícula se aprueba el día del vencimiento', () => {
    const obligaciones = generarObligacionesMatricula(
      TARIFAS_2026,
      0,
      new Date('2026-12-01'),
      new Date('2026-11-27'),
    );

    expect(
      obligaciones.filter(o => o.tipoPago === 'PENSION')
        .map(o => o.concepto)
    ).toEqual([
      'Pensión de noviembre 2026',
      'Pensión de diciembre 2026',
    ]);
  });

  it('excluye noviembre cuando la matrícula se aprueba después de su vencimiento', () => {
    const obligaciones = generarObligacionesMatricula(
      TARIFAS_2026,
      0,
      new Date('2026-12-05'),
      new Date('2026-11-28'),
    );

    expect(
      obligaciones.filter(o => o.tipoPago === 'PENSION')
        .map(o => o.concepto)
    ).toEqual(['Pensión de diciembre 2026']);
  });

  it('solo genera matrícula cuando todas las pensiones vencieron', () => {
    const obligaciones = generarObligacionesMatricula(
      TARIFAS_2026,
      0,
      new Date('2027-01-05'),
      new Date('2027-01-01'),
    );

    expect(obligaciones).toHaveLength(1);
    expect(obligaciones[0].tipoPago).toBe('MATRICULA');
  });
});

describe('calcularFechaLimiteMatricula', () => {
  it('usa el inicio de clases si aún no llega', () => {
    const limite = calcularFechaLimiteMatricula(
      new Date('2027-03-01'),
      new Date('2026-10-11'),
      7,
    );

    expect(limite.toISOString().slice(0, 10)).toBe('2027-03-01');
  });

  it('da días de plazo si el año ya empezó', () => {
    const limite = calcularFechaLimiteMatricula(
      new Date('2026-03-02'),
      new Date('2026-10-11'),
      7,
    );

    expect(limite.toISOString().slice(0, 10)).toBe('2026-10-18');
  });
});

describe('calcularProporcionalPrimeraPension', () => {
  it('calcula 11 días restantes de octubre', () => {
    const adicional = calcularProporcionalPrimeraPension(
      650,
      new Date('2026-10-20'),
    );

    expect(adicional).toBe(230.65);
  });

  it('calcula correctamente febrero', () => {
    const adicional = calcularProporcionalPrimeraPension(
      600,
      new Date('2027-02-20'),
    );

    expect(adicional).toBe(171.43);
  });

  it('no cobra adicional el último día del mes', () => {
    const adicional = calcularProporcionalPrimeraPension(
      650,
      new Date('2026-10-31'),
    );

    expect(adicional).toBe(0);
  });
});
