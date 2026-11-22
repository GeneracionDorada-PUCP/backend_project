/**
 * @description Pruebas de las reglas puras del bloqueo de usuarios: cuándo se puede bloquear o desbloquear
 * una cuenta, qué avisos acompañan al bloqueo y a qué estado vuelve una cuenta al desbloquearse.
 */
import { estado_cuenta } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { CodigoAdvertencia } from '../../tipos/roles.types.js';
import { MotivoBloqueo, type SituacionCuenta } from '../../tipos/bloqueo.types.js';
import { accionDisponible, estadoAlDesbloquear, evaluarBloqueo } from '../validar-bloqueo.js';

const CAMBIO = new Date('2026-11-01T10:00:00Z');
const ACCESO = new Date('2026-11-02T10:00:00Z');

/** Docente con cuenta activa, que no es quien actúa y con otros administradores y directores activos. */
function situacion(cambios: Partial<SituacionCuenta> = {}): SituacionCuenta {
  return {
    personaId: 'persona-1',
    nombre: 'Ana Pérez',
    cuentaId: 'cuenta-1',
    estado: estado_cuenta.ACTIVA,
    contrasenaCambiadaEn: CAMBIO,
    ultimoAcceso: ACCESO,
    esLaPropiaCuenta: false,
    esAdministrador: false,
    esDirector: false,
    administradoresActivosOtros: 1,
    directoresActivosOtros: 1,
    ...cambios,
  };
}

describe('evaluarBloqueo', () => {
  it('rechaza a una persona sin cuenta con SIN_CUENTA (CA-53)', () => {
    const resultado = evaluarBloqueo(situacion({ cuentaId: null, estado: null }), 'BLOQUEAR');
    expect(resultado).toEqual({ permitido: false, motivo: MotivoBloqueo.SIN_CUENTA });
  });

  it('permite bloquear una cuenta activa (CA-39)', () => {
    expect(evaluarBloqueo(situacion(), 'BLOQUEAR')).toEqual({ permitido: true, advertencias: [] });
  });

  it('permite bloquear una cuenta pendiente (CA-40)', () => {
    const resultado = evaluarBloqueo(situacion({ estado: estado_cuenta.PENDIENTE }), 'BLOQUEAR');
    expect(resultado.permitido).toBe(true);
  });

  it('rechaza bloquear una cuenta ya bloqueada con YA_BLOQUEADA (CA-54)', () => {
    const resultado = evaluarBloqueo(situacion({ estado: estado_cuenta.BLOQUEADA }), 'BLOQUEAR');
    expect(resultado).toEqual({ permitido: false, motivo: MotivoBloqueo.YA_BLOQUEADA });
  });

  it('rechaza desbloquear una cuenta que no está bloqueada con NO_BLOQUEADA (CA-54)', () => {
    const resultado = evaluarBloqueo(situacion(), 'DESBLOQUEAR');
    expect(resultado).toEqual({ permitido: false, motivo: MotivoBloqueo.NO_BLOQUEADA });
  });

  it('permite desbloquear una cuenta bloqueada, aunque sea la propia', () => {
    const resultado = evaluarBloqueo(
      situacion({ estado: estado_cuenta.BLOQUEADA, esLaPropiaCuenta: true }),
      'DESBLOQUEAR',
    );
    expect(resultado).toEqual({ permitido: true, advertencias: [] });
  });

  it('rechaza bloquear la propia cuenta con CUENTA_PROPIA (CA-49)', () => {
    const resultado = evaluarBloqueo(situacion({ esLaPropiaCuenta: true }), 'BLOQUEAR');
    expect(resultado).toEqual({ permitido: false, motivo: MotivoBloqueo.CUENTA_PROPIA });
  });

  it('rechaza bloquear al único administrador activo con ULTIMO_ADMINISTRADOR (CA-50)', () => {
    const resultado = evaluarBloqueo(
      situacion({ esAdministrador: true, administradoresActivosOtros: 0 }),
      'BLOQUEAR',
    );
    expect(resultado).toEqual({ permitido: false, motivo: MotivoBloqueo.ULTIMO_ADMINISTRADOR });
  });

  it('permite bloquear a un administrador si hay otro activo (CA-51)', () => {
    const resultado = evaluarBloqueo(
      situacion({ esAdministrador: true, administradoresActivosOtros: 1 }),
      'BLOQUEAR',
    );
    expect(resultado.permitido).toBe(true);
  });

  it('avisa SIN_DIRECTOR al bloquear al único Director, sin impedirlo (CA-52)', () => {
    const resultado = evaluarBloqueo(
      situacion({ esDirector: true, directoresActivosOtros: 0 }),
      'BLOQUEAR',
    );
    expect(resultado).toEqual({ permitido: true, advertencias: [CodigoAdvertencia.SIN_DIRECTOR] });
  });

  it('no avisa al bloquear a un Director si hay otro activo', () => {
    const resultado = evaluarBloqueo(
      situacion({ esDirector: true, directoresActivosOtros: 1 }),
      'BLOQUEAR',
    );
    expect(resultado).toEqual({ permitido: true, advertencias: [] });
  });
});

describe('estadoAlDesbloquear', () => {
  it('vuelve a ACTIVA si la persona ya cambió su contraseña (CA-46)', () => {
    expect(estadoAlDesbloquear({ contrasenaCambiadaEn: CAMBIO, ultimoAcceso: null })).toBe(
      estado_cuenta.ACTIVA,
    );
  });

  it('vuelve a PENDIENTE si nunca cambió ni usó su contraseña temporal (CA-47)', () => {
    expect(estadoAlDesbloquear({ contrasenaCambiadaEn: null, ultimoAcceso: null })).toBe(
      estado_cuenta.PENDIENTE,
    );
  });

  it('vuelve a ACTIVA si es una cuenta antigua sin cambio registrado que ya inició sesión (CA-59)', () => {
    expect(estadoAlDesbloquear({ contrasenaCambiadaEn: null, ultimoAcceso: ACCESO })).toBe(
      estado_cuenta.ACTIVA,
    );
  });
});

describe('accionDisponible', () => {
  it('ofrece BLOQUEAR en una cuenta activa o pendiente', () => {
    expect(accionDisponible(situacion())).toBe('BLOQUEAR');
    expect(accionDisponible(situacion({ estado: estado_cuenta.PENDIENTE }))).toBe('BLOQUEAR');
  });

  it('ofrece DESBLOQUEAR en una cuenta bloqueada', () => {
    expect(accionDisponible(situacion({ estado: estado_cuenta.BLOQUEADA }))).toBe('DESBLOQUEAR');
  });

  it('no ofrece nada sin cuenta', () => {
    expect(accionDisponible(situacion({ cuentaId: null, estado: null }))).toBeNull();
  });
});
