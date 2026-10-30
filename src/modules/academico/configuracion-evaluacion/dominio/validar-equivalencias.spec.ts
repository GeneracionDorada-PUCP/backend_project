import { describe, expect, it } from 'vitest';
import {
  condicion_nivel_logro,
  NivelLogroCatalogo,
  RangoEquivalencia,
} from './configuracion-evaluacion.types.js';
import {
  calcularNotaMinimaAprobatoria,
  validarTablaEquivalencias,
} from './validar-equivalencias.js';

const niveles: NivelLogroCatalogo[] = [
  { id: 'ad', nombre: 'AD', valorOrdinal: 4, condicion: condicion_nivel_logro.APROBADO },
  { id: 'a', nombre: 'A', valorOrdinal: 3, condicion: condicion_nivel_logro.APROBADO },
  { id: 'b', nombre: 'B', valorOrdinal: 2, condicion: condicion_nivel_logro.APROBADO_REGULAR },
  { id: 'c', nombre: 'C', valorOrdinal: 1, condicion: condicion_nivel_logro.DESAPROBADO },
];

/** Tabla del ejemplo de la historia de usuario AC-H23. */
const tablaValida = (): RangoEquivalencia[] => [
  { nivelLogroId: 'ad', valorMinimo: 18, valorMaximo: 20 },
  { nivelLogroId: 'a', valorMinimo: 14, valorMaximo: 17 },
  { nivelLogroId: 'b', valorMinimo: 11, valorMaximo: 13 },
  { nivelLogroId: 'c', valorMinimo: 0, valorMaximo: 10 },
];

describe('validarTablaEquivalencias', () => {
  it('acepta la tabla de ejemplo con rangos enteros', () => {
    expect(validarTablaEquivalencias(tablaValida(), niveles)).toEqual([]);
  });

  it('acepta los rangos en cualquier orden de entrada', () => {
    const desordenada = [...tablaValida()].reverse();
    expect(validarTablaEquivalencias(desordenada, niveles)).toEqual([]);
  });

  it('rechaza una tabla a la que le falta un nivel', () => {
    const sinC = tablaValida().filter((rango) => rango.nivelLogroId !== 'c');
    expect(validarTablaEquivalencias(sinC, niveles)).toEqual([
      'Falta definir el rango del nivel C.',
    ]);
  });

  it('rechaza un nivel repetido', () => {
    const repetida = [...tablaValida(), { nivelLogroId: 'a', valorMinimo: 1, valorMaximo: 2 }];
    expect(validarTablaEquivalencias(repetida, niveles)).toEqual([
      'El nivel A está repetido en la tabla.',
    ]);
  });

  it('rechaza un nivel que no está en el catálogo', () => {
    const conExtra = [...tablaValida(), { nivelLogroId: 'zz', valorMinimo: 1, valorMaximo: 2 }];
    expect(validarTablaEquivalencias(conExtra, niveles)).toEqual([
      'La tabla incluye un nivel de logro que no existe en el catálogo.',
    ]);
  });

  it('detecta un vacío entre dos niveles', () => {
    const tabla = tablaValida();
    tabla[1] = { nivelLogroId: 'a', valorMinimo: 15, valorMaximo: 17 };
    const errores = validarTablaEquivalencias(tabla, niveles);
    expect(errores).toEqual([
      'Hay un vacío entre los niveles B y A: A debe empezar en 14.',
    ]);
  });

  it('detecta un solapamiento entre dos niveles', () => {
    const tabla = tablaValida();
    tabla[2] = { nivelLogroId: 'b', valorMinimo: 11, valorMaximo: 14 };
    const errores = validarTablaEquivalencias(tabla, niveles);
    expect(errores).toEqual([
      'Los niveles B y A se solapan: A debe empezar en 15.',
    ]);
  });

  it('exige que la escala empiece en 0', () => {
    const tabla = tablaValida();
    tabla[3] = { nivelLogroId: 'c', valorMinimo: 1, valorMaximo: 10 };
    expect(validarTablaEquivalencias(tabla, niveles)).toEqual([
      'El nivel C debe empezar en 0 para cubrir toda la escala.',
    ]);
  });

  it('exige que la escala termine en 20', () => {
    const tabla = tablaValida();
    tabla[0] = { nivelLogroId: 'ad', valorMinimo: 18, valorMaximo: 19 };
    expect(validarTablaEquivalencias(tabla, niveles)).toEqual([
      'El nivel AD debe terminar en 20 para cubrir toda la escala.',
    ]);
  });

  it('rechaza un rango con la nota mínima mayor que la máxima', () => {
    const tabla = tablaValida();
    tabla[1] = { nivelLogroId: 'a', valorMinimo: 17, valorMaximo: 14 };
    expect(validarTablaEquivalencias(tabla, niveles)).toContain(
      'En el nivel A, la nota mínima no puede ser mayor que la máxima.',
    );
  });

  it('rechaza notas fuera de la escala de 0 a 20', () => {
    const tabla = tablaValida();
    tabla[0] = { nivelLogroId: 'ad', valorMinimo: 18, valorMaximo: 21 };
    expect(validarTablaEquivalencias(tabla, niveles)).toEqual([
      'Las notas del nivel AD deben estar entre 0 y 20.',
    ]);
  });

  it('exige continuidad de centésimas cuando se usan límites decimales', () => {
    const tabla = tablaValida();
    tabla[1] = { nivelLogroId: 'a', valorMinimo: 14, valorMaximo: 17.5 };
    expect(validarTablaEquivalencias(tabla, niveles)).toEqual([
      'Hay un vacío entre los niveles A y AD: AD debe empezar en 17.51.',
    ]);
  });

  it('rechaza valores que no son números', () => {
    const tabla = tablaValida();
    tabla[2] = { nivelLogroId: 'b', valorMinimo: Number.NaN, valorMaximo: 13 };
    expect(validarTablaEquivalencias(tabla, niveles)).toEqual([
      'El nivel B debe tener nota mínima y nota máxima.',
    ]);
  });

});

describe('calcularNotaMinimaAprobatoria', () => {
  it('es la nota mínima del nivel más bajo que no desaprueba (11 en la tabla de ejemplo)', () => {
    expect(calcularNotaMinimaAprobatoria(tablaValida(), niveles)).toBe(11);
  });

  it('sigue a la tabla si el colegio mueve el rango de B', () => {
    const tabla: RangoEquivalencia[] = [
      { nivelLogroId: 'ad', valorMinimo: 18, valorMaximo: 20 },
      { nivelLogroId: 'a', valorMinimo: 15, valorMaximo: 17 },
      { nivelLogroId: 'b', valorMinimo: 12, valorMaximo: 14 },
      { nivelLogroId: 'c', valorMinimo: 0, valorMaximo: 11 },
    ];
    expect(calcularNotaMinimaAprobatoria(tabla, niveles)).toBe(12);
  });
});
