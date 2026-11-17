import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { estado_cuenta } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { RevocacionTokens } from '../../aplicacion/revocacion-tokens.js';
import {
  CODIGO_CUENTA_BLOQUEADA,
  MENSAJE_CUENTA_BLOQUEADA,
} from '../../autenticacion.constants.js';
import type { JwtPayload } from '../../dominio/autenticacion.types.js';
import { JwtStrategy } from '../jwt.strategy.js';

/** La fila que devuelve la consulta única de la estrategia: cuenta, persona y roles ya agrupados. */
const FILA = {
  id: 'cta-1',
  correo_acceso: 'a@colegio.edu.pe',
  estado: estado_cuenta.ACTIVA as string,
  bloqueado_hasta: null as Date | null,
  contrasena_cambiada_en: null as Date | null,
  nombres: 'Ana' as string | null,
  apellido_paterno: 'Pérez' as string | null,
  apellido_materno: null as string | null,
  roles: ['Tutor'],
};

function crear(fila: typeof FILA | null = FILA) {
  const prisma = { $queryRaw: vi.fn().mockResolvedValue(fila ? [fila] : []) };
  const revocacion = new RevocacionTokens();
  const config = { get: () => 'x'.repeat(40) } as unknown as ConfigService;
  const estrategia = new JwtStrategy(config, prisma as unknown as PrismaService, revocacion);
  return { estrategia, revocacion, prisma };
}

const PAYLOAD: JwtPayload = {
  sub: 'cta-1',
  correo: 'a@colegio.edu.pe',
  roles: ['Tutor'],
  jti: 'jti-1',
  iat: 1_000,
  exp: 2_800,
};

describe('JwtStrategy: sesión del token', () => {
  it('deja en el usuario el identificador y las fechas del token para poder cerrarlo y renovarlo', async () => {
    const { estrategia } = crear();

    const usuario = await estrategia.validate(PAYLOAD);

    expect(usuario.sesion).toEqual({
      jti: 'jti-1',
      emitidoEn: 1_000,
      expiraEn: 2_800,
      extensiones: 0,
    });
  });

  it('toma del token cuántas veces se extendió la sesión', async () => {
    const { estrategia } = crear();

    const usuario = await estrategia.validate({ ...PAYLOAD, ext: 1 });

    expect(usuario.sesion?.extensiones).toBe(1);
  });

  it('rechaza un token que ya fue cerrado con el cierre de sesión', async () => {
    const { estrategia, revocacion } = crear();
    revocacion.revocar('jti-1', 2_800);

    await expect(estrategia.validate(PAYLOAD)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('el rechazo de un token cerrado lleva el código SESION_CERRADA para distinguirlo de uno vencido', async () => {
    const { estrategia, revocacion } = crear();
    revocacion.revocar('jti-1', 2_800);

    const error: unknown = await estrategia.validate(PAYLOAD).catch((e: unknown) => e);

    expect((error as UnauthorizedException).getResponse()).toMatchObject({
      message: 'La sesión fue cerrada',
      codigo: 'SESION_CERRADA',
    });
  });

  it('un token sin identificador (anterior a este cambio) sigue siendo válido', async () => {
    const { estrategia } = crear();
    const { jti: _jti, ...sinJti } = PAYLOAD;

    const usuario = await estrategia.validate(sinJti);

    expect(usuario.id).toBe('cta-1');
  });
});

describe('JwtStrategy: sesiones anteriores al último cambio de contraseña', () => {
  /** Fecha del cambio de contraseña a partir de un instante en segundos desde 1970 (más los milisegundos). */
  const cambioEn = (segundos: number, milisegundos = 0): Date =>
    new Date(segundos * 1000 + milisegundos);

  it('rechaza un token emitido antes del cambio con el código SESION_CERRADA', async () => {
    const { estrategia } = crear({ ...FILA, contrasena_cambiada_en: cambioEn(2_000) });

    const error: unknown = await estrategia.validate(PAYLOAD).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getResponse()).toMatchObject({
      message: 'La sesión fue cerrada',
      codigo: 'SESION_CERRADA',
    });
  });

  it('acepta un token emitido después del cambio', async () => {
    const { estrategia } = crear({ ...FILA, contrasena_cambiada_en: cambioEn(500) });

    await expect(estrategia.validate(PAYLOAD)).resolves.toMatchObject({ id: 'cta-1' });
  });

  it('acepta un token emitido en el mismo segundo del cambio, aunque el cambio traiga milisegundos', async () => {
    const { estrategia } = crear({ ...FILA, contrasena_cambiada_en: cambioEn(1_000, 700) });

    await expect(estrategia.validate(PAYLOAD)).resolves.toMatchObject({ id: 'cta-1' });
  });

  it('no rechaza ningún token mientras la cuenta no haya cambiado nunca su contraseña', async () => {
    const { estrategia } = crear({ ...FILA, contrasena_cambiada_en: null });

    await expect(estrategia.validate(PAYLOAD)).resolves.toMatchObject({ id: 'cta-1' });
  });

  it('un token sin instante de emisión no se compara y sigue valiendo hasta vencer', async () => {
    const { estrategia } = crear({ ...FILA, contrasena_cambiada_en: cambioEn(2_000) });
    const { iat: _iat, ...sinIat } = PAYLOAD;

    await expect(estrategia.validate(sinIat)).resolves.toMatchObject({ id: 'cta-1' });
  });

  it('lee la fecha del cambio en la misma consulta de la cuenta, sin agregar otra', async () => {
    const { estrategia, prisma } = crear({ ...FILA, contrasena_cambiada_en: cambioEn(500) });

    await estrategia.validate(PAYLOAD);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });
});

describe('JwtStrategy: datos de la cuenta con una sola consulta', () => {
  it('valida la cuenta con una única consulta a la base', async () => {
    const { estrategia, prisma } = crear();

    await estrategia.validate(PAYLOAD);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('arma el usuario con el nombre, el correo y todos los roles de la cuenta', async () => {
    const { estrategia } = crear({
      ...FILA,
      apellido_materno: 'Ruiz',
      roles: ['Tutor', 'Docente'],
    });

    const usuario = await estrategia.validate(PAYLOAD);

    expect(usuario).toMatchObject({
      id: 'cta-1',
      correo: 'a@colegio.edu.pe',
      roles: ['Tutor', 'Docente'],
      nombres: 'Ana',
      apellidoPaterno: 'Pérez',
      apellidoMaterno: 'Ruiz',
      debeCambiarPassword: false,
    });
  });

  it('una cuenta pendiente debe cambiar la contraseña', async () => {
    const { estrategia } = crear({ ...FILA, estado: estado_cuenta.PENDIENTE });

    const usuario = await estrategia.validate(PAYLOAD);

    expect(usuario.debeCambiarPassword).toBe(true);
  });

  it('rechaza una cuenta que no existe', async () => {
    const { estrategia } = crear(null);

    await expect(estrategia.validate(PAYLOAD)).rejects.toThrow(
      'Cuenta no encontrada o token inválido',
    );
  });

  it('CA-41: una cuenta bloqueada por la administración corta la sesión abierta con el mensaje y el código de bloqueo', async () => {
    const { estrategia } = crear({ ...FILA, estado: estado_cuenta.BLOQUEADA });

    const error: unknown = await estrategia.validate(PAYLOAD).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getResponse()).toEqual({
      message: MENSAJE_CUENTA_BLOQUEADA,
      codigo: CODIGO_CUENTA_BLOQUEADA,
    });
  });

  it('rechaza una cuenta bloqueada temporalmente', async () => {
    const { estrategia } = crear({ ...FILA, bloqueado_hasta: new Date(Date.now() + 60_000) });

    await expect(estrategia.validate(PAYLOAD)).rejects.toThrow(
      'La cuenta se encuentra temporalmente bloqueada',
    );
  });

  it('acepta una cuenta cuyo bloqueo temporal ya terminó', async () => {
    const { estrategia } = crear({ ...FILA, bloqueado_hasta: new Date(Date.now() - 60_000) });

    await expect(estrategia.validate(PAYLOAD)).resolves.toMatchObject({ id: 'cta-1' });
  });

  it('rechaza una cuenta sin persona asociada', async () => {
    const { estrategia } = crear({
      ...FILA,
      nombres: null,
      apellido_paterno: null,
      apellido_materno: null,
    });

    await expect(estrategia.validate(PAYLOAD)).rejects.toThrow(
      'La cuenta no tiene una persona asociada',
    );
  });
});
