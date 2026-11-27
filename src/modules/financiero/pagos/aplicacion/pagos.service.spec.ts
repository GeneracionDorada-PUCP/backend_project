import {
  estado_matricula,
  estado_obligacion,
  type Prisma,
} from '@prisma/client';

import { PagosService } from './pagos.service.js';

describe('PagosService - primera pensión proporcional', () => {
  const matriculaId = 'matricula-prueba';

  let service: PagosService;
  let tx: ReturnType<typeof crearTransaccionSimulada>;
  function crearTransaccionSimulada() {
    return {
      matricula: {
        findUniqueOrThrow: vi.fn(),
      },
      obligacion_pago: {
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      pago_transaccion: {
        count: vi.fn().mockResolvedValue(0),
      },
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T17:00:00Z'));

    tx = crearTransaccionSimulada();

    service = Object.create(PagosService.prototype);

    Object.defineProperty(service, 'logger', {
        value: {
            warn: vi.fn(),
            log: vi.fn(),
            error: vi.fn(),
        },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function configurarMatricula(
    anio = 2026,
    descuento = 0,
  ) {
    tx.matricula.findUniqueOrThrow.mockResolvedValue({
      estado: Object.values(estado_matricula).find(
        (estado) => estado !== estado_matricula.CONFIRMADA,
      ),
      porcentaje_descuento: descuento,
      anio_escolar: { anio },
    });
  }

  function configurarPensiones() {
    tx.obligacion_pago.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'pension-diciembre',
        monto_base: 650,
        estado_obligacion: estado_obligacion.PENDIENTE,
      });
  }

  async function ejecutarAjuste() {
    await service['ajustarPrimeraPension'](
      tx as unknown as Prisma.TransactionClient,
      matriculaId,
    );
  }

  it('suma el proporcional a la pensión de diciembre', async () => {
    configurarMatricula();
    configurarPensiones();

    await ejecutarAjuste();

    expect(tx.obligacion_pago.update).toHaveBeenCalledWith({
      where: { id: 'pension-diciembre' },
      data: {
        monto_base: 866.67,
        descuento_aplicado: 0,
        monto_total: 866.67,
      },
    });
  });

  it('aplica el descuento al nuevo monto de la pensión', async () => {
    configurarMatricula(2026, 10);
    configurarPensiones();

    await ejecutarAjuste();

    expect(tx.obligacion_pago.update).toHaveBeenCalledWith({
      where: { id: 'pension-diciembre' },
      data: {
        monto_base: 866.67,
        descuento_aplicado: 86.67,
        monto_total: 780,
      },
    });
  });

  it('no aplica proporcional a matrículas anticipadas', async () => {
    configurarMatricula(2027);

    await ejecutarAjuste();

    expect(tx.obligacion_pago.findFirst).not.toHaveBeenCalled();
    expect(tx.obligacion_pago.update).not.toHaveBeenCalled();
    expect(tx.obligacion_pago.delete).not.toHaveBeenCalled();
  });


    it('agrega el proporcional y elimina la pensión pendiente del mes actual', async () => {
        configurarMatricula();

        tx.obligacion_pago.findFirst
            .mockResolvedValueOnce({
            id: 'pension-noviembre',
            monto_base: 650,
            estado_obligacion: estado_obligacion.PENDIENTE,
            })
            .mockResolvedValueOnce({
            id: 'pension-diciembre',
            monto_base: 650,
            estado_obligacion: estado_obligacion.PENDIENTE,
            });

        await ejecutarAjuste();

        expect(tx.obligacion_pago.update).toHaveBeenCalledWith({
            where: { id: 'pension-diciembre' },
            data: {
            monto_base: 866.67,
            descuento_aplicado: 0,
            monto_total: 866.67,
            },
        });

        expect(tx.obligacion_pago.delete).toHaveBeenCalledWith({
            where: { id: 'pension-noviembre' },
        });
    });

    it('no modifica ni elimina pensiones que tienen pagos registrados', async () => {
        configurarMatricula();

        tx.obligacion_pago.findFirst.mockResolvedValueOnce({
            id: 'pension-noviembre',
            monto_base: 650,
            estado_obligacion: estado_obligacion.PENDIENTE,
        });

        tx.pago_transaccion.count.mockResolvedValueOnce(1);

        await ejecutarAjuste();

        expect(tx.obligacion_pago.update).not.toHaveBeenCalled();
        expect(tx.obligacion_pago.delete).not.toHaveBeenCalled();
    });

});

describe('PagosService - pago registrado en el colegio', () => {
  function crearServicio(montoTotal: number) {
    const service = Object.create(PagosService.prototype) as PagosService;
    const obtenerCobroPagableEnCaja = vi.fn().mockResolvedValue({
      obligacion: { id: 'pension-1', monto_total: montoTotal },
      matriculaId: 'matricula-1',
    });
    Object.defineProperty(service, 'estadoCuenta', { value: { obtenerCobroPagableEnCaja } });
    Object.defineProperty(service, 'logger', { value: { log: vi.fn() } });
    const conRegistro = service as unknown as {
      registrarTransaccion: (pago: unknown) => Promise<unknown>;
    };
    const registrarTransaccion = vi
      .spyOn(conRegistro, 'registrarTransaccion')
      .mockResolvedValue({ id: 'comprobante-1' });
    return { service, obtenerCobroPagableEnCaja, registrarTransaccion };
  }

  it('cobra el monto vigente del cobro y guarda el medio y el número de operación', async () => {
    const { service, obtenerCobroPagableEnCaja, registrarTransaccion } = crearServicio(378.5);

    await service.registrarPagoManual('pension-1', 'TRANSFERENCIA', ' 00123456 ');

    expect(obtenerCobroPagableEnCaja).toHaveBeenCalledWith('pension-1');
    expect(registrarTransaccion).toHaveBeenCalledWith(
      expect.objectContaining({
        obligacionId: 'pension-1',
        montoCentimos: 37850,
        referencia: 'TRANSFERENCIA 00123456',
        tarjetaUltimosDigitos: null,
        codigoOperacion: expect.stringMatching(/^CAJA-/),
      }),
    );
  });

  it('un pago en efectivo no necesita número de operación', async () => {
    const { service, registrarTransaccion } = crearServicio(350);

    await service.registrarPagoManual('pension-1', 'EFECTIVO');

    expect(registrarTransaccion).toHaveBeenCalledWith(
      expect.objectContaining({ referencia: 'EFECTIVO', montoCentimos: 35000 }),
    );
  });
});
