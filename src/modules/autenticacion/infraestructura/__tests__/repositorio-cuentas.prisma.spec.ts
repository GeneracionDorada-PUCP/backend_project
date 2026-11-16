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
    create: vi.fn().mockResolvedValue({ id: 'cta-nueva' }),
  };
  const token_restablecimiento = { updateMany: vi.fn().mockResolvedValue({ count: 0 }) };
  const persona = { findUnique: vi.fn().mockResolvedValue(null) };
  const apoderado = { findFirst: vi.fn().mockResolvedValue(null) };
  const rol = { findFirst: vi.fn().mockResolvedValue(null) };
  const cuenta_rol = { create: vi.fn().mockResolvedValue({}) };
  const tx = { cuenta_usuario, cuenta_rol };
  const transaccion = vi.fn((arg: unknown) =>
    typeof arg === 'function'
      ? (arg as (cliente: typeof tx) => unknown)(tx)
      : Promise.all(arg as Promise<unknown>[]),
  );
  const repositorio = new RepositorioCuentasPrisma({
    cuenta_usuario,
    token_restablecimiento,
    persona,
    apoderado,
    rol,
    cuenta_rol,
    $transaction: transaccion,
  } as unknown as PrismaService);
  return {
    repositorio,
    cuenta_usuario,
    token_restablecimiento,
    persona,
    apoderado,
    rol,
    cuenta_rol,
    transaccion,
  };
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

describe('RepositorioCuentasPrisma.buscarPorCorreo', () => {
  it('busca la cuenta por su correo de acceso, pidiendo solo lo que necesita la recuperación', async () => {
    const { repositorio, cuenta_usuario } = crear();

    await repositorio.buscarPorCorreo('ana@colegio.edu.pe');

    expect(cuenta_usuario.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { correo_acceso: 'ana@colegio.edu.pe' },
      select: {
        id: true,
        correo_acceso: true,
        estado: true,
        persona_id: true,
      },
    });
  });

  it('devuelve la cuenta con el id de su persona, sin cargar relaciones: una sola consulta exista o no la cuenta', async () => {
    const { repositorio, cuenta_usuario } = crear();
    cuenta_usuario.findUnique.mockResolvedValue({
      id: 'cta-1',
      correo_acceso: 'ana@colegio.edu.pe',
      estado: estado_cuenta.PENDIENTE,
      persona_id: 'per-1',
    });

    expect(await repositorio.buscarPorCorreo('ana@colegio.edu.pe')).toEqual({
      id: 'cta-1',
      correoAcceso: 'ana@colegio.edu.pe',
      estado: estado_cuenta.PENDIENTE,
      personaId: 'per-1',
    });
  });

  it('devuelve null si no hay una cuenta con ese correo', async () => {
    const { repositorio } = crear();

    expect(await repositorio.buscarPorCorreo('nadie@colegio.edu.pe')).toBeNull();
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

  it('anula los enlaces de restablecimiento pendientes de la cuenta, en la misma transacción', async () => {
    const { repositorio, token_restablecimiento, transaccion } = crear();
    const ahora = new Date('2026-11-13T10:00:00.000Z');

    await repositorio.guardarContrasena('cta-1', 'hash-nuevo', ahora);

    expect(transaccion).toHaveBeenCalledTimes(1);
    expect(token_restablecimiento.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { cuenta_usuario_id: 'cta-1', fecha_uso: null, fecha_anulacion: null },
      data: { fecha_anulacion: ahora },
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

describe('RepositorioCuentasPrisma.buscarPorCorreoConRelaciones', () => {
  it('busca la cuenta por su correo con la persona y los roles, y la devuelve', async () => {
    const { repositorio, cuenta_usuario } = crear();
    const registro = { id: 'cta-1', persona: {}, cuenta_rol: [] };
    cuenta_usuario.findUnique.mockResolvedValue(registro);

    expect(await repositorio.buscarPorCorreoConRelaciones('ana@colegio.edu.pe')).toBe(registro);

    expect(cuenta_usuario.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { correo_acceso: 'ana@colegio.edu.pe' },
      include: { persona: true, cuenta_rol: { include: { rol: true } } },
    });
  });

  it('devuelve null si no hay una cuenta con ese correo', async () => {
    const { repositorio } = crear();

    expect(await repositorio.buscarPorCorreoConRelaciones('nadie@colegio.edu.pe')).toBeNull();
  });
});

describe('RepositorioCuentasPrisma.registrarAccesoCorrecto', () => {
  it('limpia los intentos y el bloqueo, anota el último acceso y devuelve la cuenta con sus relaciones', async () => {
    const { repositorio, cuenta_usuario } = crear();
    const ahora = new Date('2026-11-13T10:00:00.000Z');
    const actualizada = { id: 'cta-1', persona: {}, cuenta_rol: [] };
    cuenta_usuario.update.mockResolvedValue(actualizada);

    expect(await repositorio.registrarAccesoCorrecto('cta-1', ahora)).toBe(actualizada);

    expect(cuenta_usuario.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'cta-1' },
      data: { intentos_fallidos: 0, bloqueado_hasta: null, ultimo_acceso: ahora },
      include: { persona: true, cuenta_rol: { include: { rol: true } } },
    });
  });
});

describe('RepositorioCuentasPrisma: datos para generar credenciales', () => {
  it('buscarPersona devuelve el id, los nombres y el apellido paterno, o null', async () => {
    const { repositorio, persona } = crear();
    persona.findUnique.mockResolvedValue({
      id: 'per-1',
      nombres: 'María',
      apellido_paterno: 'García',
    });

    expect(await repositorio.buscarPersona('per-1')).toEqual({
      id: 'per-1',
      nombres: 'María',
      apellidoPaterno: 'García',
    });
    expect(persona.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'per-1' },
      select: { id: true, nombres: true, apellido_paterno: true },
    });

    persona.findUnique.mockResolvedValue(null);
    expect(await repositorio.buscarPersona('per-x')).toBeNull();
  });

  it('personaTieneCuenta consulta la cuenta de la persona', async () => {
    const { repositorio, cuenta_usuario } = crear();

    expect(await repositorio.personaTieneCuenta('per-1')).toBe(false);
    cuenta_usuario.findUnique.mockResolvedValue({ id: 'cta-1' });
    expect(await repositorio.personaTieneCuenta('per-1')).toBe(true);

    expect(cuenta_usuario.findUnique).toHaveBeenCalledWith({
      where: { persona_id: 'per-1' },
      select: { id: true },
    });
  });

  it('correoEnUso consulta la cuenta con ese correo de acceso', async () => {
    const { repositorio, cuenta_usuario } = crear();

    expect(await repositorio.correoEnUso('ana@colegio.edu.pe')).toBe(false);
    cuenta_usuario.findUnique.mockResolvedValue({ id: 'cta-1' });
    expect(await repositorio.correoEnUso('ana@colegio.edu.pe')).toBe(true);

    expect(cuenta_usuario.findUnique).toHaveBeenCalledWith({
      where: { correo_acceso: 'ana@colegio.edu.pe' },
      select: { id: true },
    });
  });

  it('buscarRolPorNombre devuelve el id del rol o null', async () => {
    const { repositorio, rol } = crear();
    rol.findFirst.mockResolvedValue({ id: 'rol-1' });

    expect(await repositorio.buscarRolPorNombre('Docente')).toEqual({ id: 'rol-1' });
    expect(rol.findFirst).toHaveBeenCalledExactlyOnceWith({
      where: { nombre: 'Docente' },
      select: { id: true },
    });

    rol.findFirst.mockResolvedValue(null);
    expect(await repositorio.buscarRolPorNombre('Inexistente')).toBeNull();
  });

  it('personaEsApoderado solo cuenta apoderados que no fueron eliminados', async () => {
    const { repositorio, apoderado } = crear();

    expect(await repositorio.personaEsApoderado('per-1')).toBe(false);
    apoderado.findFirst.mockResolvedValue({ id: 'apo-1' });
    expect(await repositorio.personaEsApoderado('per-1')).toBe(true);

    expect(apoderado.findFirst).toHaveBeenCalledWith({
      where: { persona_id: 'per-1', fecha_eliminacion: null },
      select: { id: true },
    });
  });

  it('crearCuentaTemporal crea la cuenta pendiente y le asigna su rol en una sola transacción', async () => {
    const { repositorio, cuenta_usuario, cuenta_rol, transaccion } = crear();

    const creada = await repositorio.crearCuentaTemporal({
      personaId: 'per-1',
      correoAcceso: 'ana@colegio.edu.pe',
      contrasenaHash: 'hash-temporal',
      rolId: 'rol-1',
    });

    expect(creada).toEqual({ id: 'cta-nueva' });
    expect(transaccion).toHaveBeenCalledTimes(1);
    expect(cuenta_usuario.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        persona_id: 'per-1',
        correo_acceso: 'ana@colegio.edu.pe',
        contrasena_hash: 'hash-temporal',
        estado: estado_cuenta.PENDIENTE,
        correo_confirmado: true,
      },
    });
    expect(cuenta_rol.create).toHaveBeenCalledExactlyOnceWith({
      data: { cuenta_usuario_id: 'cta-nueva', rol_id: 'rol-1' },
    });
  });
});
