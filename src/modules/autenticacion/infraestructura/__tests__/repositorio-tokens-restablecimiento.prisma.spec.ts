import { estado_cuenta } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { datosContrasenaDefinitiva } from '../datos-contrasena.js';
import { RepositorioTokensRestablecimientoPrisma } from '../repositorio-tokens-restablecimiento.prisma.js';

/**
 * Pruebas con Prisma simulado: verifican qué consulta y qué escribe el repositorio de enlaces de
 * restablecimiento, y en qué orden, sin tocar la base de datos.
 */

const AHORA = new Date('2026-11-13T10:00:00.000Z');
const UN_DIA_MS = 24 * 60 * 60 * 1000;

function crear() {
  const token_restablecimiento = {
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    create: vi.fn().mockResolvedValue({}),
    count: vi.fn().mockResolvedValue(0),
    findFirst: vi.fn().mockResolvedValue(null),
    findUnique: vi.fn().mockResolvedValue(null),
  };
  const cuenta_usuario = { update: vi.fn().mockResolvedValue({}) };
  const tx = { token_restablecimiento, cuenta_usuario };
  const transaccion = vi.fn((arg: unknown) =>
    typeof arg === 'function'
      ? (arg as (cliente: typeof tx) => unknown)(tx)
      : Promise.all(arg as Promise<unknown>[]),
  );
  const prisma = { ...tx, $transaction: transaccion };
  const repositorio = new RepositorioTokensRestablecimientoPrisma(
    prisma as unknown as PrismaService,
  );
  return { repositorio, token_restablecimiento, cuenta_usuario, transaccion };
}

const orden = (mock: ReturnType<typeof vi.fn>): number => mock.mock.invocationCallOrder[0];

describe('RepositorioTokensRestablecimientoPrisma.crear', () => {
  it('anula los enlaces vigentes, borra los vencidos hace más de un día y guarda el nuevo, en ese orden y en una transacción', async () => {
    const { repositorio, token_restablecimiento, transaccion } = crear();
    const expiraEn = new Date(AHORA.getTime() + 10 * 60_000);

    await repositorio.crear('cta-1', 'hash-nuevo', expiraEn, AHORA);

    expect(transaccion).toHaveBeenCalledTimes(1);
    expect(token_restablecimiento.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { cuenta_usuario_id: 'cta-1', fecha_uso: null, fecha_anulacion: null },
      data: { fecha_anulacion: AHORA },
    });
    expect(token_restablecimiento.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        cuenta_usuario_id: 'cta-1',
        fecha_expiracion: { lt: new Date(AHORA.getTime() - UN_DIA_MS) },
      },
    });
    expect(token_restablecimiento.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        cuenta_usuario_id: 'cta-1',
        token_hash: 'hash-nuevo',
        fecha_creacion: AHORA,
        fecha_expiracion: expiraEn,
      },
    });
    expect(orden(token_restablecimiento.updateMany)).toBeLessThan(
      orden(token_restablecimiento.deleteMany),
    );
    expect(orden(token_restablecimiento.deleteMany)).toBeLessThan(
      orden(token_restablecimiento.create),
    );
  });
});

describe('RepositorioTokensRestablecimientoPrisma.contarCreadosDesde', () => {
  it('cuenta los enlaces de la cuenta creados desde la fecha dada', async () => {
    const { repositorio, token_restablecimiento } = crear();
    token_restablecimiento.count.mockResolvedValue(2);
    const desde = new Date(AHORA.getTime() - 60 * 60_000);

    const total = await repositorio.contarCreadosDesde('cta-1', desde);

    expect(total).toBe(2);
    expect(token_restablecimiento.count).toHaveBeenCalledExactlyOnceWith({
      where: { cuenta_usuario_id: 'cta-1', fecha_creacion: { gte: desde } },
    });
  });
});

describe('RepositorioTokensRestablecimientoPrisma.estaVigente', () => {
  it('pide un enlace sin uso, sin anulación, sin vencer y de una cuenta activa o pendiente', async () => {
    const { repositorio, token_restablecimiento } = crear();

    await repositorio.estaVigente('hash-1', AHORA);

    expect(token_restablecimiento.findFirst).toHaveBeenCalledExactlyOnceWith({
      where: {
        token_hash: 'hash-1',
        fecha_uso: null,
        fecha_anulacion: null,
        fecha_expiracion: { gt: AHORA },
        cuenta_usuario: { estado: { in: [estado_cuenta.ACTIVA, estado_cuenta.PENDIENTE] } },
      },
      select: { id: true },
    });
  });

  it('es vigente si lo encuentra y no lo es si no', async () => {
    const { repositorio, token_restablecimiento } = crear();

    expect(await repositorio.estaVigente('hash-1', AHORA)).toBe(false);
    token_restablecimiento.findFirst.mockResolvedValue({ id: 'tok-1' });
    expect(await repositorio.estaVigente('hash-1', AHORA)).toBe(true);
  });
});

describe('RepositorioTokensRestablecimientoPrisma.restablecer', () => {
  const ENLACE = { cuenta_usuario_id: 'cta-1', cuenta_usuario: { estado: estado_cuenta.ACTIVA } };

  it('con un enlace vigente reclama el token, guarda la contraseña, anula los demás enlaces y devuelve la cuenta', async () => {
    const { repositorio, token_restablecimiento, cuenta_usuario } = crear();
    token_restablecimiento.findUnique.mockResolvedValue(ENLACE);
    token_restablecimiento.updateMany.mockResolvedValue({ count: 1 });

    const cuenta = await repositorio.restablecer('hash-1', 'hash-clave', AHORA);

    expect(cuenta).toBe('cta-1');
    expect(token_restablecimiento.updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        token_hash: 'hash-1',
        fecha_uso: null,
        fecha_anulacion: null,
        fecha_expiracion: { gt: AHORA },
      },
      data: { fecha_uso: AHORA },
    });
    expect(cuenta_usuario.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'cta-1' },
      data: datosContrasenaDefinitiva('hash-clave', AHORA),
    });
    expect(token_restablecimiento.updateMany).toHaveBeenNthCalledWith(2, {
      where: { cuenta_usuario_id: 'cta-1', fecha_uso: null, fecha_anulacion: null },
      data: { fecha_anulacion: AHORA },
    });
  });

  it('una cuenta pendiente también se restablece y queda activa', async () => {
    const { repositorio, token_restablecimiento, cuenta_usuario } = crear();
    token_restablecimiento.findUnique.mockResolvedValue({
      ...ENLACE,
      cuenta_usuario: { estado: estado_cuenta.PENDIENTE },
    });
    token_restablecimiento.updateMany.mockResolvedValue({ count: 1 });

    expect(await repositorio.restablecer('hash-1', 'hash-clave', AHORA)).toBe('cta-1');
    expect(
      (cuenta_usuario.update.mock.calls[0][0] as { data: { estado: string } }).data.estado,
    ).toBe(estado_cuenta.ACTIVA);
  });

  it.each([estado_cuenta.INACTIVA, estado_cuenta.BLOQUEADA])(
    'una cuenta %s no se restablece ni se reactiva, y el enlace no se consume',
    async (estado) => {
      const { repositorio, token_restablecimiento, cuenta_usuario } = crear();
      token_restablecimiento.findUnique.mockResolvedValue({
        ...ENLACE,
        cuenta_usuario: { estado },
      });

      expect(await repositorio.restablecer('hash-1', 'hash-clave', AHORA)).toBeNull();

      expect(token_restablecimiento.updateMany).not.toHaveBeenCalled();
      expect(cuenta_usuario.update).not.toHaveBeenCalled();
    },
  );

  it('un token que no existe devuelve null sin escribir nada', async () => {
    const { repositorio, token_restablecimiento, cuenta_usuario } = crear();

    expect(await repositorio.restablecer('hash-x', 'hash-clave', AHORA)).toBeNull();

    expect(token_restablecimiento.updateMany).not.toHaveBeenCalled();
    expect(cuenta_usuario.update).not.toHaveBeenCalled();
  });

  it('si otra persona ya reclamó el enlace (ninguna fila afectada) devuelve null y no toca la cuenta', async () => {
    const { repositorio, token_restablecimiento, cuenta_usuario } = crear();
    token_restablecimiento.findUnique.mockResolvedValue(ENLACE);
    token_restablecimiento.updateMany.mockResolvedValue({ count: 0 });

    expect(await repositorio.restablecer('hash-1', 'hash-clave', AHORA)).toBeNull();

    expect(token_restablecimiento.updateMany).toHaveBeenCalledTimes(1);
    expect(cuenta_usuario.update).not.toHaveBeenCalled();
  });

  it('todo ocurre dentro de una transacción', async () => {
    const { repositorio, transaccion, token_restablecimiento } = crear();
    token_restablecimiento.findUnique.mockResolvedValue(ENLACE);
    token_restablecimiento.updateMany.mockResolvedValue({ count: 1 });

    await repositorio.restablecer('hash-1', 'hash-clave', AHORA);

    expect(transaccion).toHaveBeenCalledTimes(1);
  });
});
