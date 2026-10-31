import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RevocacionTokens } from '../revocacion-tokens.js';

const AHORA = new Date('2026-10-30T10:00:00Z');
const enSegundos = (fecha: Date) => Math.floor(fecha.getTime() / 1000);

describe('RevocacionTokens', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(AHORA);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('un token revocado figura como revocado y uno que nunca se revocó no', () => {
    const revocacion = new RevocacionTokens();

    revocacion.revocar('jti-1', enSegundos(AHORA) + 1800);

    expect(revocacion.estaRevocado('jti-1')).toBe(true);
    expect(revocacion.estaRevocado('jti-2')).toBe(false);
  });

  it('un token sin identificador no puede estar revocado', () => {
    expect(new RevocacionTokens().estaRevocado(undefined)).toBe(false);
  });

  it('una revocación con fecha futura vale solo desde esa fecha', () => {
    const revocacion = new RevocacionTokens();

    revocacion.revocar('jti-1', enSegundos(AHORA) + 1800, AHORA.getTime() + 30_000);

    expect(revocacion.estaRevocado('jti-1')).toBe(false);
    vi.setSystemTime(new Date(AHORA.getTime() + 29_000));
    expect(revocacion.estaRevocado('jti-1')).toBe(false);
    vi.setSystemTime(new Date(AHORA.getTime() + 30_000));
    expect(revocacion.estaRevocado('jti-1')).toBe(true);
  });

  it('revocar de nuevo sin fecha adelanta la revocación a este instante', () => {
    const revocacion = new RevocacionTokens();
    revocacion.revocar('jti-1', enSegundos(AHORA) + 1800, AHORA.getTime() + 30_000);

    revocacion.revocar('jti-1', enSegundos(AHORA) + 1800);

    expect(revocacion.estaRevocado('jti-1')).toBe(true);
  });

  it('una segunda revocación no retrasa la que ya estaba programada', () => {
    const revocacion = new RevocacionTokens();
    revocacion.revocar('jti-1', enSegundos(AHORA) + 1800, AHORA.getTime() + 30_000);

    revocacion.revocar('jti-1', enSegundos(AHORA) + 1800, AHORA.getTime() + 90_000);

    vi.setSystemTime(new Date(AHORA.getTime() + 30_000));
    expect(revocacion.estaRevocado('jti-1')).toBe(true);
  });

  it('tieneRevocacion distingue un token con revocación programada aunque aún valga', () => {
    const revocacion = new RevocacionTokens();
    revocacion.revocar('jti-1', enSegundos(AHORA) + 1800, AHORA.getTime() + 30_000);

    expect(revocacion.estaRevocado('jti-1')).toBe(false);
    expect(revocacion.tieneRevocacion('jti-1')).toBe(true);
    expect(revocacion.tieneRevocacion('jti-2')).toBe(false);
  });

  it('olvida los tokens ya vencidos al revocar otro, para que la lista no crezca sin fin', () => {
    const revocacion = new RevocacionTokens();
    revocacion.revocar('viejo', enSegundos(AHORA) + 60);

    vi.setSystemTime(new Date(AHORA.getTime() + 120_000));
    revocacion.revocar('nuevo', enSegundos(new Date()) + 1800);

    expect(revocacion.estaRevocado('viejo')).toBe(false);
    expect(revocacion.estaRevocado('nuevo')).toBe(true);
  });

  describe('apagada', () => {
    it('revocar no tiene efecto: ningún token figura como cerrado', () => {
      const revocacion = new RevocacionTokens(false);

      revocacion.revocar('jti-1', enSegundos(AHORA) + 1800);

      expect(revocacion.estaRevocado('jti-1')).toBe(false);
      expect(revocacion.tieneRevocacion('jti-1')).toBe(false);
    });

    it.each([
      ['true', true],
      ['false', false],
      ['', false],
      [undefined, false],
    ])('con SESION_AVANZADA=%j la revocación %s', (valor, activa) => {
      const revocacion = RevocacionTokens.desdeConfiguracion(valor);

      revocacion.revocar('jti-1', enSegundos(AHORA) + 1800);

      expect(revocacion.estaRevocado('jti-1')).toBe(activa);
    });
  });
});
