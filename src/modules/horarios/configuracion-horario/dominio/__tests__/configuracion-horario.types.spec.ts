import { describe, expect, it } from 'vitest';
import { generarFranjas } from '../configuracion-horario.types.js';

describe('generarFranjas', () => {
  it('encadena las horas y coloca los recesos en la secuencia', () => {
    const franjas = generarFranjas({
      horaInicio: '08:00',
      duracionHoraMin: 45,
      cantidadHoras: 4,
      recesos: [{ despuesDeHora: 2, duracionMin: 30 }],
    });

    expect(
      franjas.map(({ orden, horaInicio, horaFin }) => ({ orden, horaInicio, horaFin })),
    ).toEqual([
      { orden: 1, horaInicio: '08:00', horaFin: '08:45' },
      { orden: 2, horaInicio: '08:45', horaFin: '09:30' },
      { orden: 3, horaInicio: '10:00', horaFin: '10:45' },
      { orden: 4, horaInicio: '10:45', horaFin: '11:30' },
    ]);
  });

  it('rechaza recesos duplicados y posiciones fuera del rango', () => {
    const base = { horaInicio: '08:00', duracionHoraMin: 45, cantidadHoras: 4 };
    expect(() =>
      generarFranjas({
        ...base,
        recesos: [
          { despuesDeHora: 2, duracionMin: 10 },
          { despuesDeHora: 2, duracionMin: 15 },
        ],
      }),
    ).toThrow('Ya existe un receso');
    expect(() =>
      generarFranjas({ ...base, recesos: [{ despuesDeHora: 4, duracionMin: 10 }] }),
    ).toThrow('entre 1 y 3');
  });

  it('rechaza jornadas que exceden las 23:59', () => {
    expect(() =>
      generarFranjas({ horaInicio: '23:30', duracionHoraMin: 45, cantidadHoras: 1, recesos: [] }),
    ).toThrow('no puede terminar después de las 23:59');
  });
});
