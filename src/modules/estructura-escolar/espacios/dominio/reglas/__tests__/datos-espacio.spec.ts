import { describe, expect, it } from 'vitest';
import { CodigoErrorEspacio } from '../../errores/codigo-error-espacio.js';
import { ErrorEspacio } from '../../errores/error-espacio.js';
import { claveDeNombre, normalizarDatosEspacio } from '../datos-espacio.js';

const BASE = { nombre: 'Sala de música', tipo: 'SALA_DE_MUSICA', capacidad: 25 };

function codigoDe(accion: () => unknown): CodigoErrorEspacio | undefined {
  try {
    accion();
  } catch (error) {
    return error instanceof ErrorEspacio ? error.codigo : undefined;
  }
  return undefined;
}

describe('normalizarDatosEspacio', () => {
  it('recorta el nombre y la descripción', () => {
    const datos = normalizarDatosEspacio({
      ...BASE,
      nombre: '  Sala de música  ',
      descripcion: '  Taller por turnos ',
    });

    expect(datos).toEqual({
      nombre: 'Sala de música',
      tipo: 'SALA_DE_MUSICA',
      descripcion: 'Taller por turnos',
      capacidad: 25,
    });
  });

  it('una descripción en blanco o ausente queda en null', () => {
    expect(normalizarDatosEspacio({ ...BASE, descripcion: '   ' }).descripcion).toBeNull();
    expect(normalizarDatosEspacio({ ...BASE, descripcion: null }).descripcion).toBeNull();
    expect(normalizarDatosEspacio({ ...BASE }).descripcion).toBeNull();
  });

  it('rechaza un nombre de menos de 2 o de más de 100 caracteres', () => {
    expect(codigoDe(() => normalizarDatosEspacio({ ...BASE, nombre: ' A ' }))).toBe(
      CodigoErrorEspacio.ESPACIO_DATOS_INVALIDOS,
    );
    expect(codigoDe(() => normalizarDatosEspacio({ ...BASE, nombre: 'x'.repeat(101) }))).toBe(
      CodigoErrorEspacio.ESPACIO_DATOS_INVALIDOS,
    );
    expect(normalizarDatosEspacio({ ...BASE, nombre: 'Ab' }).nombre).toBe('Ab');
    expect(normalizarDatosEspacio({ ...BASE, nombre: 'x'.repeat(100) }).nombre).toHaveLength(100);
  });

  it.each([0, -3, 1.5, 501, Number.NaN])('rechaza la capacidad %s', (capacidad) => {
    expect(codigoDe(() => normalizarDatosEspacio({ ...BASE, capacidad }))).toBe(
      CodigoErrorEspacio.ESPACIO_DATOS_INVALIDOS,
    );
  });

  it('acepta las capacidades 1 y 500', () => {
    expect(normalizarDatosEspacio({ ...BASE, capacidad: 1 }).capacidad).toBe(1);
    expect(normalizarDatosEspacio({ ...BASE, capacidad: 500 }).capacidad).toBe(500);
  });

  it('rechaza un tipo fuera del catálogo', () => {
    expect(codigoDe(() => normalizarDatosEspacio({ ...BASE, tipo: 'PISCINA' }))).toBe(
      CodigoErrorEspacio.ESPACIO_DATOS_INVALIDOS,
    );
  });

  it('rechaza una descripción de más de 500 caracteres', () => {
    expect(
      codigoDe(() => normalizarDatosEspacio({ ...BASE, descripcion: 'x'.repeat(501) })),
    ).toBe(CodigoErrorEspacio.ESPACIO_DATOS_INVALIDOS);
  });
});

describe('claveDeNombre', () => {
  it('ignora mayúsculas, tildes y espacios repetidos', () => {
    expect(claveDeNombre('  Aula   Mágna ')).toBe(claveDeNombre('aula magna'));
    expect(claveDeNombre('Sala de MÚSICA')).toBe('sala de musica');
  });

  it('distingue nombres distintos', () => {
    expect(claveDeNombre('Aula 1.° A')).not.toBe(claveDeNombre('Aula 1.° B'));
  });
});
