import { describe, expect, it } from 'vitest';
import { competenciaAplicaAGrado } from './correspondencia-grado-ciclo.js';

describe('competenciaAplicaAGrado', () => {
  const primero = { nombre: '1ro de Secundaria', edad_inferior: 11 };
  const segundo = { nombre: '2do de Secundaria', edad_inferior: 12 };
  const tercero = { nombre: '3ro de Secundaria', edad_inferior: 13 };
  const cuarto = { nombre: '4to de Secundaria', edad_inferior: 14 };
  const quinto = { nombre: '5to de Secundaria', edad_inferior: 15 };

  it('aplica a todos los grados cuando el ciclo es "Todos los grados" o "TODOS"', () => {
    for (const grado of [primero, segundo, tercero, cuarto, quinto]) {
      expect(competenciaAplicaAGrado('Todos los grados', grado)).toBe(true);
      expect(competenciaAplicaAGrado('TODOS', grado)).toBe(true);
    }
  });

  it('aplica solo al grado exacto cuando el ciclo es un grado específico', () => {
    expect(competenciaAplicaAGrado('4to de Secundaria', cuarto)).toBe(true);
    expect(competenciaAplicaAGrado('4to de secundaria', cuarto)).toBe(true);
    expect(competenciaAplicaAGrado('4to de Secundaria', quinto)).toBe(false);
    expect(competenciaAplicaAGrado('4to de Secundaria', primero)).toBe(false);
  });

  it('aplica a 1ro y 2do para Ciclo VI y a 3ro, 4to y 5to para Ciclo VII', () => {
    expect(competenciaAplicaAGrado('VI', primero)).toBe(true);
    expect(competenciaAplicaAGrado('VI', segundo)).toBe(true);
    expect(competenciaAplicaAGrado('VI', tercero)).toBe(false);
    expect(competenciaAplicaAGrado('Ciclo VI', segundo)).toBe(true);

    expect(competenciaAplicaAGrado('VII', segundo)).toBe(false);
    expect(competenciaAplicaAGrado('VII', tercero)).toBe(true);
    expect(competenciaAplicaAGrado('VII', cuarto)).toBe(true);
    expect(competenciaAplicaAGrado('VII', quinto)).toBe(true);
    expect(competenciaAplicaAGrado('Ciclo VII', quinto)).toBe(true);
  });
});
