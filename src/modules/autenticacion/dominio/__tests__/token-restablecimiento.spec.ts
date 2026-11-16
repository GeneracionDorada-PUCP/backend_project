/**
 * @description Pruebas del token del enlace de restablecimiento: es aleatorio, solo se guarda su hash y el hash
 * no permite reconstruirlo.
 */
import { describe, expect, it } from 'vitest';
import { generarTokenRestablecimiento, hashearToken } from '../token-restablecimiento.js';

describe('token del enlace de restablecimiento', () => {
  it('el token tiene 43 caracteres base64url (32 bytes aleatorios)', () => {
    const { token } = generarTokenRestablecimiento();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('dos tokens consecutivos son distintos', () => {
    expect(generarTokenRestablecimiento().token).not.toBe(generarTokenRestablecimiento().token);
  });

  it('el hash es el SHA-256 en hexadecimal (64 caracteres) del token', () => {
    const { token, hash } = generarTokenRestablecimiento();

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashearToken(token));
  });

  it('el hash no contiene el token', () => {
    const { token, hash } = generarTokenRestablecimiento();

    expect(hash).not.toContain(token);
  });

  it('el hash de un valor conocido coincide con el SHA-256 de referencia', () => {
    expect(hashearToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
