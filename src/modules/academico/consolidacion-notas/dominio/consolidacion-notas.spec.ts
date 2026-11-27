import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  calcularPromedioNumerico,
  consolidarPromedioNumericoPonderado,
  clasificarPromedio,
  consolidarPromedioNumerico,
  consolidarPromedioCualitativo,
  consolidarPromedioCualitativoPonderado,
  formatearNotaCuantitativa,
  normalizarNotaCuantitativa,
  redondearNota,
  type EquivalenciaConNivel,
} from './consolidacion-notas.js';

const equivalencias: EquivalenciaConNivel[] = [
  { nivelLogroId: 'c', nombre: 'C', valorOrdinal: 1, valorMinimo: 0, valorMaximo: 10 },
  { nivelLogroId: 'b', nombre: 'B', valorOrdinal: 2, valorMinimo: 11, valorMaximo: 13 },
  { nivelLogroId: 'a', nombre: 'A', valorOrdinal: 3, valorMinimo: 14, valorMaximo: 17 },
  { nivelLogroId: 'ad', nombre: 'AD', valorOrdinal: 4, valorMinimo: 18, valorMaximo: 20 },
];

describe('motor de consolidación cuantitativa', () => {
  it('calcula 16, 18 y 19 con decimales, pero muestra y convierte la nota redondeada (18 → AD)', () => {
    const resultado = consolidarPromedioNumerico([16, 18, 19], equivalencias);
    expect(resultado?.promedioExacto.toString()).toBe('17.666666666666666667');
    expect(resultado?.promedioMostrado).toBe('18');
    expect(resultado?.equivalencia.nombre).toBe('AD');
  });

  it('calcula el resultado ponderado de las hojas del contenido y lo redondea', () => {
    const resultado = consolidarPromedioNumericoPonderado(
      [
        { valor: 12, peso: 1 },
        { valor: 13, peso: 1 },
        { valor: 19, peso: 8 },
      ],
      equivalencias,
    );
    expect(resultado?.promedioExacto.toString()).toBe('17.7');
    expect(resultado?.promedioMostrado).toBe('18');
    expect(resultado?.equivalencia.nombre).toBe('AD');
  });

  it('10,5 se redondea a 11 y se convierte como 11 (B)', () => {
    const resultado = consolidarPromedioNumerico([10, 11], equivalencias);
    expect(resultado?.promedioExacto.toString()).toBe('10.5');
    expect(resultado?.promedioMostrado).toBe('11');
    expect(resultado?.equivalencia.nombre).toBe('B');
  });

  it('10,4 se redondea a 10 y se convierte como 10 (C)', () => {
    const resultado = consolidarPromedioNumerico([new Prisma.Decimal('10.4')], equivalencias);
    expect(resultado?.promedioMostrado).toBe('10');
    expect(resultado?.equivalencia.nombre).toBe('C');
  });

  it('redondearNota sube desde la mitad y formatearNotaCuantitativa no muestra decimales', () => {
    expect(redondearNota('14.5').toString()).toBe('15');
    expect(redondearNota('14.49').toString()).toBe('14');
    expect(formatearNotaCuantitativa('19.995')).toBe('20');
  });

  it('usa aritmética decimal para el promedio', () => {
    expect(calcularPromedioNumerico(['0.1', '0.2'])?.toString()).toBe('0.15');
  });

  it.each([20.01, 18.123, -0.01])('rechaza la nota %s', (nota) => {
    expect(() => normalizarNotaCuantitativa(nota)).toThrow();
  });

  it('acepta cero y trata vacío como PENDIENTE', () => {
    expect(normalizarNotaCuantitativa(0)?.toString()).toBe('0');
    expect(normalizarNotaCuantitativa('')).toBeNull();
    expect(normalizarNotaCuantitativa(undefined)).toBeNull();
  });

  it('deriva la frontera superior del siguiente umbral', () => {
    expect(clasificarPromedio('10.98', equivalencias)?.nombre).toBe('C');
    expect(clasificarPromedio('10.99', equivalencias)?.nombre).toBe('C');
    expect(clasificarPromedio('10.999', equivalencias)?.nombre).toBe('C');
    expect(clasificarPromedio('11', equivalencias)?.nombre).toBe('B');
    expect(clasificarPromedio('17.99', equivalencias)?.nombre).toBe('A');
    expect(clasificarPromedio('18', equivalencias)?.nombre).toBe('AD');
    expect(clasificarPromedio('20', equivalencias)?.nombre).toBe('AD');
  });
});

describe('motor de consolidación cualitativa', () => {
  it('usa C=0, B=1, A=2 y AD=3 y resuelve el empate .5 hacia abajo', () => {
    const resultado = consolidarPromedioCualitativo([
      { id: 'c', nombre: 'C' },
      { id: 'b', nombre: 'B' },
    ]);
    expect(resultado).toMatchObject({ valorOrdinal: 0, nivel: { nombre: 'C' } });
  });

  it('consolida AD cuando el promedio ordinal es tres', () => {
    const resultado = consolidarPromedioCualitativo([{ id: 'ad', nombre: 'AD' }]);
    expect(resultado).toMatchObject({ valorOrdinal: 3, nivel: { nombre: 'AD' } });
  });

  it('pondera niveles cualitativos antes de convertir el resultado', () => {
    const resultado = consolidarPromedioCualitativoPonderado([
      { nivel: { id: 'b', nombre: 'B' }, peso: 1 },
      { nivel: { id: 'b', nombre: 'B' }, peso: 1 },
      { nivel: { id: 'ad', nombre: 'AD' }, peso: 8 },
    ]);
    expect(resultado).toMatchObject({ valorOrdinal: 3, nivel: { nombre: 'AD' } });
  });
});
