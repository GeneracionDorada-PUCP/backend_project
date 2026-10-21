import { describe, expect, it } from 'vitest';
import { Jornada } from '../jornada.js';

function crearJornada(): Jornada {
  return new Jornada(
    [
      { id: 'f5', orden: 5, horaInicio: '11:30', horaFin: '12:15' },
      { id: 'f1', orden: 1, horaInicio: '08:00', horaFin: '08:45' },
      { id: 'f2', orden: 2, horaInicio: '08:45', horaFin: '09:30' },
      { id: 'f3', orden: 3, horaInicio: '09:30', horaFin: '10:15' },
      { id: 'f4', orden: 4, horaInicio: '10:15', horaFin: '11:00' },
    ],
    [{ despuesDeHora: 4, duracionMin: 30 }],
  );
}

describe('Jornada', () => {
  it('ordena las franjas por su orden', () => {
    expect(crearJornada().franjas.map((franja) => franja.id)).toEqual([
      'f1',
      'f2',
      'f3',
      'f4',
      'f5',
    ]);
  });

  it('busca franjas por id y su orden', () => {
    const jornada = crearJornada();

    expect(jornada.contiene('f3')).toBe(true);
    expect(jornada.contiene('f9')).toBe(false);
    expect(jornada.ordenDe('f4')).toBe(4);
    expect(jornada.ordenDe('f9')).toBeUndefined();
  });

  it('considera consecutivas las franjas sin saltos, en cualquier orden de entrada', () => {
    const jornada = crearJornada();

    expect(jornada.sonConsecutivas(['f2'])).toBe(true);
    expect(jornada.sonConsecutivas(['f2', 'f3'])).toBe(true);
    expect(jornada.sonConsecutivas(['f3', 'f2', 'f1'])).toBe(true);
  });

  it('no considera consecutivas las franjas con saltos, repetidas o desconocidas', () => {
    const jornada = crearJornada();

    expect(jornada.sonConsecutivas(['f1', 'f3'])).toBe(false);
    expect(jornada.sonConsecutivas(['f2', 'f2'])).toBe(false);
    expect(jornada.sonConsecutivas(['f2', 'f9'])).toBe(false);
    expect(jornada.sonConsecutivas([])).toBe(false);
  });

  it('el receso no separa franjas consecutivas', () => {
    expect(crearJornada().sonConsecutivas(['f4', 'f5'])).toBe(true);
  });

  it('encuentra el receso que ocurre después de una hora', () => {
    const jornada = crearJornada();

    expect(jornada.recesoDespuesDe(4)).toEqual({ despuesDeHora: 4, duracionMin: 30 });
    expect(jornada.recesoDespuesDe(2)).toBeUndefined();
  });
});
