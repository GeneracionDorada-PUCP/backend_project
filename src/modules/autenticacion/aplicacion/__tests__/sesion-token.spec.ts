/**
 * @description Pruebas del ciclo de vida del token de sesión: identificador propio en cada token, token
 * nuevo al renovar y token revocado al cerrar sesión.
 */
import type { JwtService } from '@nestjs/jwt';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { ConflictException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import {
  GRACIA_EXTENSION_SEGUNDOS,
  MAX_EXTENSIONES_SESION,
} from '../../autenticacion.constants.js';
import { AutenticacionService } from '../autenticacion.service.js';
import type { RepositorioCuentas } from '../../dominio/puertos/repositorio-cuentas.js';
import { RevocacionTokens } from '../revocacion-tokens.js';

const CLAVE = 'ClaveCorrecta2026!';

function crear() {
  const cuenta = {
    id: 'cta-1',
    persona_id: 'per-1',
    correo_acceso: 'a@colegio.edu.pe',
    contrasena_hash: bcrypt.hashSync(CLAVE, 4),
    estado: estado_cuenta.ACTIVA as estado_cuenta,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    persona: { nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: null },
    cuenta_rol: [{ rol: { id: 'rol-1', nombre: Rol.TUTOR } }],
  };
  const prisma = {
    cuenta_usuario: {
      findUnique: vi.fn().mockResolvedValue(cuenta),
      update: vi.fn().mockResolvedValue(cuenta),
    },
  };
  const sign = vi.fn().mockReturnValue('token-firmado');
  const revocacion = new RevocacionTokens();
  const registrar = vi.fn();
  const servicio = new AutenticacionService(
    prisma as unknown as PrismaService,
    { sign } as unknown as JwtService,
    {} as unknown as MailService,
    { registrar } as unknown as AuditoriaService,
    revocacion,
    {} as unknown as RepositorioCuentas,
  );
  return { servicio, sign, revocacion, registrar };
}

describe('AutenticacionService: token de sesión', () => {
  it('el inicio de sesión firma el token con un identificador propio (jti)', async () => {
    const { servicio, sign } = crear();

    await servicio.login('a@colegio.edu.pe', CLAVE);

    expect(sign).toHaveBeenCalledExactlyOnceWith(
      { sub: 'cta-1', correo: 'a@colegio.edu.pe', roles: [Rol.TUTOR], ext: 0 },
      { jwtid: expect.stringMatching(/^[0-9a-f-]{36}$/) },
    );
  });

  it('emitirToken firma un token nuevo con otro identificador cada vez', () => {
    const { servicio, sign } = crear();
    const usuario = { id: 'cta-1', correo: 'a@colegio.edu.pe', roles: [Rol.TUTOR] };

    const token = servicio.emitirToken(usuario);
    servicio.emitirToken(usuario);

    expect(token).toBe('token-firmado');
    const identificadores = sign.mock.calls.map(
      ([, opciones]) => (opciones as { jwtid: string }).jwtid,
    );
    expect(new Set(identificadores).size).toBe(2);
  });

  it('cerrar sesión revoca el token de esa sesión hasta que venza', () => {
    const { servicio, revocacion } = crear();

    servicio.cerrarSesion('cta-1', '10.0.0.5', {
      jti: 'jti-1',
      emitidoEn: 1_000,
      expiraEn: 9_999_999_999,
      extensiones: 0,
    });

    expect(revocacion.estaRevocado('jti-1')).toBe(true);
  });

  it('cerrar sesión con un token antiguo sin identificador no falla', () => {
    const { servicio } = crear();

    expect(servicio.cerrarSesion('cta-1', '10.0.0.5')).toEqual({
      message: 'Sesión cerrada correctamente',
    });
  });
});

describe('AutenticacionService: extender la sesión', () => {
  const AHORA = new Date('2026-10-30T10:00:00Z');
  const seg = (fecha: Date) => Math.floor(fecha.getTime() / 1000);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(AHORA);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function usuario(extensiones: number, jti = 'jti-1') {
    return {
      id: 'cta-1',
      correo: 'a@colegio.edu.pe',
      roles: [Rol.TUTOR],
      nombres: 'Ana',
      apellidoPaterno: 'Pérez',
      apellidoMaterno: null,
      sesion: { jti, emitidoEn: seg(AHORA) - 1700, expiraEn: seg(AHORA) + 100, extensiones },
    };
  }

  it('la primera vez entrega un token nuevo que ya cuenta una extensión', () => {
    const { servicio, sign } = crear();

    const respuesta = servicio.extenderSesion(usuario(0), '10.0.0.5');

    expect(respuesta).toEqual({ access_token: 'token-firmado' });
    expect(sign).toHaveBeenCalledExactlyOnceWith(
      { sub: 'cta-1', correo: 'a@colegio.edu.pe', roles: [Rol.TUTOR], ext: 1 },
      { jwtid: expect.any(String) },
    );
  });

  it('anula el token anterior tras unos segundos de gracia, no al instante', () => {
    const { servicio, revocacion } = crear();

    servicio.extenderSesion(usuario(0, 'jti-viejo'), '10.0.0.5');

    expect(revocacion.estaRevocado('jti-viejo')).toBe(false);
    vi.setSystemTime(new Date(AHORA.getTime() + GRACIA_EXTENSION_SEGUNDOS * 1000));
    expect(revocacion.estaRevocado('jti-viejo')).toBe(true);
  });

  it('deja constancia de la extensión en la bitácora', () => {
    const { servicio, registrar } = crear();

    servicio.extenderSesion(usuario(0), '::ffff:10.0.0.5');

    expect(registrar).toHaveBeenCalledExactlyOnceWith({
      cuentaUsuarioId: 'cta-1',
      ip: '10.0.0.5',
      accion: 'EXTENDER_SESION',
      entidadAfectada: 'cuenta_usuario',
      entidadId: 'cta-1',
      resultado: 'EXITO',
    });
  });

  it('la segunda vez no se puede: hay que iniciar sesión de nuevo', () => {
    const { servicio, sign } = crear();

    expect(() => servicio.extenderSesion(usuario(MAX_EXTENSIONES_SESION), '10.0.0.5')).toThrow(
      ConflictException,
    );
    expect(sign).not.toHaveBeenCalled();
  });

  it('un token que ya fue reemplazado no se puede extender otra vez durante la gracia', () => {
    const { servicio, sign } = crear();
    servicio.extenderSesion(usuario(0, 'jti-viejo'), '10.0.0.5');
    sign.mockClear();

    expect(() => servicio.extenderSesion(usuario(0, 'jti-viejo'), '10.0.0.5')).toThrow(
      ConflictException,
    );
    expect(sign).not.toHaveBeenCalled();
  });

  it('un token anterior a este cambio, sin datos de sesión, tampoco se extiende', () => {
    const { servicio } = crear();
    const { sesion: _sesion, ...sinSesion } = usuario(0);

    expect(() => servicio.extenderSesion(sinSesion, '10.0.0.5')).toThrow(ConflictException);
  });
});
