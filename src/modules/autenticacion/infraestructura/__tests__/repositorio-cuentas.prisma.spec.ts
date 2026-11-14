import { estado_cuenta } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { RepositorioCuentasPrisma } from '../repositorio-cuentas.prisma.js';

/**
 * Pruebas con Prisma simulado: verifican qué consulta y qué escribe el repositorio de cuentas, sin tocar
 * la base de datos.
 */

function crear() {
  const cuenta_usuario = {
    findUnique: vi.fn().mockResolvedValue(null),
    update: vi.fn().mockResolvedValue(undefined),
  };
  const repositorio = new RepositorioCuentasPrisma({ cuenta_usuario } as unknown as PrismaService);
  return { repositorio, cuenta_usuario };
}

describe('RepositorioCuentasPrisma.buscarPorId', () => {
  it('busca la cuenta por su identificador con su persona y los roles', async () => {
    const { repositorio, cuenta_usuario } = crear();

    await repositorio.buscarPorId('cta-1');

    expect(cuenta_usuario.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'cta-1' },
      include: { persona: true, cuenta_rol: { include: { rol: true } } },
    });
  });

  it('devuelve la cuenta encontrada', async () => {
    const { repositorio, cuenta_usuario } = crear();
    const registro = { id: 'cta-1', persona: {}, cuenta_rol: [] };
    cuenta_usuario.findUnique.mockResolvedValue(registro);

    expect(await repositorio.buscarPorId('cta-1')).toBe(registro);
  });

  it('devuelve null si la cuenta no existe', async () => {
    const { repositorio } = crear();

    expect(await repositorio.buscarPorId('cta-x')).toBeNull();
  });
});

describe('RepositorioCuentasPrisma.guardarContrasena', () => {
  it('guarda el hash, deja la cuenta activa, reinicia el contador y anota la hora del cambio, en una sola escritura', async () => {
    const { repositorio, cuenta_usuario } = crear();
    const ahora = new Date('2026-11-13T10:00:00.000Z');

    await repositorio.guardarContrasena('cta-1', 'hash-nuevo', ahora);

    expect(cuenta_usuario.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'cta-1' },
      data: {
        contrasena_hash: 'hash-nuevo',
        estado: estado_cuenta.ACTIVA,
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        contrasena_cambiada_en: ahora,
        fecha_modificacion: ahora,
      },
    });
  });
});

describe('RepositorioCuentasPrisma.guardarIntentosFallidos', () => {
  it('guarda solo el contador y el bloqueo de la cuenta', async () => {
    const { repositorio, cuenta_usuario } = crear();
    const hasta = new Date('2026-11-13T10:15:00.000Z');

    await repositorio.guardarIntentosFallidos('cta-1', 5, hasta);

    expect(cuenta_usuario.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'cta-1' },
      data: { intentos_fallidos: 5, bloqueado_hasta: hasta },
    });
  });

  it('puede limpiar el bloqueo', async () => {
    const { repositorio, cuenta_usuario } = crear();

    await repositorio.guardarIntentosFallidos('cta-1', 1, null);

    expect(cuenta_usuario.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'cta-1' },
      data: { intentos_fallidos: 1, bloqueado_hasta: null },
    });
  });
});
