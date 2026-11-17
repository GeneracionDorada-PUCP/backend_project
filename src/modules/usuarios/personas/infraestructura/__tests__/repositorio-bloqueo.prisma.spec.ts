/**
 * @description Pruebas del adaptador Prisma del bloqueo de cuentas: arma la situación de la persona con
 * los conteos de otras cuentas activas y escribe el cambio de estado en una transacción que vuelve a
 * evaluar la regla con el candado de roles tomado.
 */
import { estado_cuenta, Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { MotivoBloqueo } from '../../dominio/tipos/bloqueo.types.js';
import { CodigoAdvertencia } from '../../dominio/tipos/roles.types.js';
import { RepositorioBloqueoPrisma } from '../repositorio-bloqueo.prisma.js';

const ESTADOS_ACTIVOS = { in: [estado_cuenta.ACTIVA, estado_cuenta.PENDIENTE] };
const CAMBIO = new Date('2026-11-01T10:00:00Z');
const ACCESO = new Date('2026-11-02T10:00:00Z');

interface ConsultaConteo {
  where: { cuenta_rol: { some: { rol: { nombre: string } } } };
}

function personaConCuenta(cuenta: Record<string, unknown> = {}, roles: string[] = [Rol.DOCENTE]) {
  return {
    id: 'persona-1',
    nombres: 'Ana María',
    apellido_paterno: 'Quispe',
    apellido_materno: 'Rojas',
    cuenta_usuario: {
      id: 'cuenta-1',
      estado: estado_cuenta.ACTIVA,
      contrasena_cambiada_en: CAMBIO,
      ultimo_acceso: ACCESO,
      cuenta_rol: roles.map((nombre) => ({ rol: { nombre } })),
      ...cuenta,
    },
  };
}

/** Prisma simulado: la transacción ejecuta su función con el mismo cliente y anota el orden de las llamadas. */
function crearRepositorio(persona: unknown, administradores = 2, directores = 1) {
  const orden: string[] = [];
  const cliente = {
    $executeRaw: vi.fn().mockImplementation(() => {
      orden.push('candado');
      return Promise.resolve(0);
    }),
    persona: { findFirst: vi.fn().mockResolvedValue(persona) },
    cuenta_usuario: {
      count: vi
        .fn()
        .mockImplementation(({ where }: ConsultaConteo) =>
          Promise.resolve(
            where.cuenta_rol.some.rol.nombre === Rol.ADMINISTRADOR ? administradores : directores,
          ),
        ),
      update: vi.fn().mockImplementation(() => {
        orden.push('escritura');
        return Promise.resolve({});
      }),
    },
  };
  const transaccion = vi
    .fn()
    .mockImplementation((funcion: (tx: typeof cliente) => unknown) => funcion(cliente));
  const prisma = { ...cliente, $transaction: transaccion };
  return {
    repositorio: new RepositorioBloqueoPrisma(prisma as never),
    cliente,
    transaccion,
    orden,
  };
}

describe('RepositorioBloqueoPrisma.situacionDe', () => {
  it('arma la situación con los roles y los conteos de otras cuentas activas (CA-58)', async () => {
    const { repositorio, cliente } = crearRepositorio(
      personaConCuenta({}, [Rol.ADMINISTRADOR, Rol.DIRECTOR]),
      3,
      2,
    );

    const situacion = await repositorio.situacionDe('persona-1', 'cuenta-9');

    expect(situacion).toEqual({
      personaId: 'persona-1',
      nombre: 'Ana María Quispe Rojas',
      cuentaId: 'cuenta-1',
      estado: estado_cuenta.ACTIVA,
      contrasenaCambiadaEn: CAMBIO,
      ultimoAcceso: ACCESO,
      esLaPropiaCuenta: false,
      esAdministrador: true,
      esDirector: true,
      administradoresActivosOtros: 3,
      directoresActivosOtros: 2,
    });
    expect(cliente.persona.findFirst.mock.calls[0][0].where).toEqual({
      id: 'persona-1',
      fecha_eliminacion: null,
    });
    const conteo = cliente.cuenta_usuario.count.mock.calls[0][0] as { where: unknown };
    expect(conteo.where).toMatchObject({
      id: { not: 'cuenta-1' },
      estado: ESTADOS_ACTIVOS,
      persona: { fecha_eliminacion: null },
    });
  });

  it('detecta que quien actúa es la propia persona (CA-49)', async () => {
    const { repositorio } = crearRepositorio(personaConCuenta());

    const situacion = await repositorio.situacionDe('persona-1', 'cuenta-1');

    expect(situacion?.esLaPropiaCuenta).toBe(true);
  });

  it('una persona sin cuenta queda sin estado ni cuenta, sin contar administradores (CA-53)', async () => {
    const { repositorio, cliente } = crearRepositorio({
      ...personaConCuenta(),
      cuenta_usuario: null,
    });

    const situacion = await repositorio.situacionDe('persona-1', 'cuenta-9');

    expect(situacion).toMatchObject({ cuentaId: null, estado: null, esLaPropiaCuenta: false });
    expect(cliente.cuenta_usuario.count).not.toHaveBeenCalled();
  });

  it('devuelve null si la persona no existe o está eliminada', async () => {
    const { repositorio } = crearRepositorio(null);

    expect(await repositorio.situacionDe('persona-1', 'cuenta-9')).toBeNull();
  });
});

describe('RepositorioBloqueoPrisma.aplicar', () => {
  it('bloquea tomando primero el candado de roles y deja la cuenta BLOQUEADA (CA-39)', async () => {
    const { repositorio, cliente, orden, transaccion } = crearRepositorio(personaConCuenta());

    const resultado = await repositorio.aplicar('persona-1', 'cuenta-9', 'BLOQUEAR');

    expect(resultado).toEqual({
      aplicado: true,
      estado: estado_cuenta.BLOQUEADA,
      advertencias: [],
    });
    expect(orden).toEqual(['candado', 'escritura']);
    expect(cliente.cuenta_usuario.update).toHaveBeenCalledWith({
      where: { id: 'cuenta-1' },
      data: { estado: estado_cuenta.BLOQUEADA, fecha_modificacion: expect.any(Date) },
    });
    expect(transaccion.mock.calls[0][1]).toEqual({
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  });

  it('vuelve a evaluar dentro de la transacción: si ya queda un solo administrador, no escribe (revisión 1)', async () => {
    const { repositorio, cliente } = crearRepositorio(personaConCuenta({}, [Rol.ADMINISTRADOR]), 0);

    const resultado = await repositorio.aplicar('persona-1', 'cuenta-9', 'BLOQUEAR');

    expect(resultado).toEqual({ aplicado: false, motivo: MotivoBloqueo.ULTIMO_ADMINISTRADOR });
    expect(cliente.cuenta_usuario.update).not.toHaveBeenCalled();
  });

  it('al bloquear al único Director devuelve la advertencia SIN_DIRECTOR (CA-52)', async () => {
    const { repositorio } = crearRepositorio(personaConCuenta({}, [Rol.DIRECTOR]), 2, 0);

    const resultado = await repositorio.aplicar('persona-1', 'cuenta-9', 'BLOQUEAR');

    expect(resultado).toEqual({
      aplicado: true,
      estado: estado_cuenta.BLOQUEADA,
      advertencias: [CodigoAdvertencia.SIN_DIRECTOR],
    });
  });

  it('rechaza bloquear una cuenta ya bloqueada sin escribir (CA-54)', async () => {
    const { repositorio, cliente } = crearRepositorio(
      personaConCuenta({ estado: estado_cuenta.BLOQUEADA }),
    );

    const resultado = await repositorio.aplicar('persona-1', 'cuenta-9', 'BLOQUEAR');

    expect(resultado).toEqual({ aplicado: false, motivo: MotivoBloqueo.YA_BLOQUEADA });
    expect(cliente.cuenta_usuario.update).not.toHaveBeenCalled();
  });

  it('desbloquea limpiando los intentos fallidos y el bloqueo temporal (CA-48)', async () => {
    const { repositorio, cliente } = crearRepositorio(
      personaConCuenta({ estado: estado_cuenta.BLOQUEADA }),
    );

    const resultado = await repositorio.aplicar('persona-1', 'cuenta-9', 'DESBLOQUEAR');

    expect(resultado).toEqual({ aplicado: true, estado: estado_cuenta.ACTIVA, advertencias: [] });
    expect(cliente.cuenta_usuario.update).toHaveBeenCalledWith({
      where: { id: 'cuenta-1' },
      data: {
        estado: estado_cuenta.ACTIVA,
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        fecha_modificacion: expect.any(Date),
      },
    });
  });

  it('desbloquea a PENDIENTE si la cuenta nunca cambió su contraseña ni inició sesión (CA-47)', async () => {
    const { repositorio } = crearRepositorio(
      personaConCuenta({
        estado: estado_cuenta.BLOQUEADA,
        contrasena_cambiada_en: null,
        ultimo_acceso: null,
      }),
    );

    const resultado = await repositorio.aplicar('persona-1', 'cuenta-9', 'DESBLOQUEAR');

    expect(resultado).toMatchObject({ aplicado: true, estado: estado_cuenta.PENDIENTE });
  });

  it('desbloquea a ACTIVA una cuenta antigua sin fecha de cambio que ya inició sesión (CA-59)', async () => {
    const { repositorio } = crearRepositorio(
      personaConCuenta({ estado: estado_cuenta.BLOQUEADA, contrasena_cambiada_en: null }),
    );

    const resultado = await repositorio.aplicar('persona-1', 'cuenta-9', 'DESBLOQUEAR');

    expect(resultado).toMatchObject({ aplicado: true, estado: estado_cuenta.ACTIVA });
  });

  it('devuelve null si la persona no existe', async () => {
    const { repositorio, cliente } = crearRepositorio(null);

    expect(await repositorio.aplicar('persona-1', 'cuenta-9', 'BLOQUEAR')).toBeNull();
    expect(cliente.cuenta_usuario.update).not.toHaveBeenCalled();
  });
});
