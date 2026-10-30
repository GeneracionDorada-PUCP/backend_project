import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { estado_cuenta } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../prisma/prisma.service.js';
import { RevocacionTokens } from '../aplicacion/revocacion-tokens.js';
import type { JwtPayload } from '../dominio/autenticacion.types.js';
import { JwtStrategy } from './jwt.strategy.js';

const CUENTA = {
  id: 'cta-1',
  correo_acceso: 'a@colegio.edu.pe',
  estado: estado_cuenta.ACTIVA,
  bloqueado_hasta: null,
  persona: { nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: null },
  cuenta_rol: [{ rol: { nombre: 'Tutor' } }],
};

function crear() {
  const prisma = { cuenta_usuario: { findUnique: vi.fn().mockResolvedValue(CUENTA) } };
  const revocacion = new RevocacionTokens();
  const config = { get: () => 'x'.repeat(40) } as unknown as ConfigService;
  const estrategia = new JwtStrategy(config, prisma as unknown as PrismaService, revocacion);
  return { estrategia, revocacion };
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

  it('un token sin identificador (anterior a este cambio) sigue siendo válido', async () => {
    const { estrategia } = crear();
    const { jti: _jti, ...sinJti } = PAYLOAD;

    const usuario = await estrategia.validate(sinJti);

    expect(usuario.id).toBe('cta-1');
  });
});
