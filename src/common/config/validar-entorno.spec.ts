import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { validarEntorno } from './validar-entorno.js';

const ENTORNO_VALIDO = {
  DATABASE_URL: 'postgresql://usuario:clave@localhost:5432/colegio_db',
  JWT_SECRET: 'a'.repeat(64),
  JWT_EXPIRES_IN: '8h',
};

describe('validarEntorno', () => {
  it('acepta un entorno completo y lo devuelve sin cambios', () => {
    expect(validarEntorno(ENTORNO_VALIDO)).toBe(ENTORNO_VALIDO);
  });

  it('acepta PORT numérico en texto y que JWT_EXPIRES_IN y PORT falten', () => {
    expect(() => validarEntorno({ ...ENTORNO_VALIDO, PORT: '3000' })).not.toThrow();
    expect(() =>
      validarEntorno({
        DATABASE_URL: ENTORNO_VALIDO.DATABASE_URL,
        JWT_SECRET: ENTORNO_VALIDO.JWT_SECRET,
      }),
    ).not.toThrow();
  });

  it('rechaza cuando faltan las variables obligatorias', () => {
    expect(() => validarEntorno({})).toThrow(/DATABASE_URL[\s\S]*JWT_SECRET/);
  });

  it('rechaza una URL de base de datos que no es de PostgreSQL', () => {
    expect(() => validarEntorno({ ...ENTORNO_VALIDO, DATABASE_URL: 'mysql://x' })).toThrow(
      /DATABASE_URL debe ser una URL de PostgreSQL/,
    );
  });

  it('rechaza un JWT_SECRET corto o con el valor de ejemplo', () => {
    expect(() => validarEntorno({ ...ENTORNO_VALIDO, JWT_SECRET: 'corto' })).toThrow(
      /al menos 32 caracteres/,
    );
    expect(() =>
      validarEntorno({
        ...ENTORNO_VALIDO,
        JWT_SECRET: 'GENERAR_CON_node_-e_crypto_randomBytes_32_hex',
      }),
    ).toThrow(/valor de ejemplo/);
  });

  it('rechaza un PORT fuera de rango', () => {
    expect(() => validarEntorno({ ...ENTORNO_VALIDO, PORT: '70000' })).toThrow(/PORT/);
  });

  it('no incluye los valores de las variables en el mensaje de error', () => {
    const secretoCorto = 'secreto-muy-corto';
    try {
      validarEntorno({ ...ENTORNO_VALIDO, JWT_SECRET: secretoCorto });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain(secretoCorto);
    }
  });
});
