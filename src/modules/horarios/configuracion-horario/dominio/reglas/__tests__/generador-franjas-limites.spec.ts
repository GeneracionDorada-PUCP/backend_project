import { describe, expect, it } from 'vitest';
import {
  MAX_DURACION_HORA_MIN,
  MAX_DURACION_RECESO_MIN,
  MAX_HORAS_PEDAGOGICAS,
} from '../../modelo/configuracion-horario.constants.js';
import { generarFranjas } from '../generador-franjas.js';
import { CodigoErrorConfiguracion } from '../../errores/codigo-error-configuracion.js';
import { ErrorConfiguracion } from '../../errores/error-configuracion.js';

const BASE = { horaInicio: '06:00', duracionHoraMin: 45, cantidadHoras: 8, recesos: [] };

function errorDe(accion: () => unknown): ErrorConfiguracion {
  try {
    accion();
  } catch (error) {
    return error as ErrorConfiguracion;
  }
  throw new Error('Se esperaba un error');
}

describe('generarFranjas: límites de la jornada', () => {
  it('rechaza más horas pedagógicas que el máximo', () => {
    const error = errorDe(() =>
      generarFranjas({ ...BASE, duracionHoraMin: 30, cantidadHoras: MAX_HORAS_PEDAGOGICAS + 1 }),
    );

    expect(error).toBeInstanceOf(ErrorConfiguracion);
    expect(error.codigo).toBe(CodigoErrorConfiguracion.JORNADA_INVALIDA);
    expect(error.message).toBe(
      `La cantidad de horas pedagógicas no puede superar ${MAX_HORAS_PEDAGOGICAS}.`,
    );
  });

  it('rechaza una hora pedagógica más larga que el máximo', () => {
    const error = errorDe(() =>
      generarFranjas({ ...BASE, duracionHoraMin: MAX_DURACION_HORA_MIN + 1, cantidadHoras: 1 }),
    );

    expect(error.codigo).toBe(CodigoErrorConfiguracion.JORNADA_INVALIDA);
    expect(error.message).toContain(`${MAX_DURACION_HORA_MIN} minutos`);
  });

  it('rechaza un receso más largo que el máximo', () => {
    const error = errorDe(() =>
      generarFranjas({
        ...BASE,
        recesos: [{ despuesDeHora: 2, duracionMin: MAX_DURACION_RECESO_MIN + 1 }],
      }),
    );

    expect(error.codigo).toBe(CodigoErrorConfiguracion.JORNADA_INVALIDA);
    expect(error.message).toContain(`${MAX_DURACION_RECESO_MIN} minutos`);
  });

  it('acepta los valores en el máximo permitido', () => {
    const franjas = generarFranjas({
      horaInicio: '00:00',
      duracionHoraMin: 45,
      cantidadHoras: MAX_HORAS_PEDAGOGICAS,
      recesos: [{ despuesDeHora: 1, duracionMin: MAX_DURACION_RECESO_MIN }],
    });

    expect(franjas).toHaveLength(MAX_HORAS_PEDAGOGICAS);
  });

  it('rechaza una duración o una cantidad que no sean enteros positivos', () => {
    expect(errorDe(() => generarFranjas({ ...BASE, duracionHoraMin: 0 })).codigo).toBe(
      CodigoErrorConfiguracion.JORNADA_INVALIDA,
    );
    expect(errorDe(() => generarFranjas({ ...BASE, cantidadHoras: 2.5 })).codigo).toBe(
      CodigoErrorConfiguracion.JORNADA_INVALIDA,
    );
    expect(
      errorDe(() => generarFranjas({ ...BASE, recesos: [{ despuesDeHora: 2, duracionMin: 0 }] }))
        .message,
    ).toBe('La duración del receso debe ser mayor que 0 minutos.');
  });
});

describe('generarFranjas: cambio de duración', () => {
  it('recalcula todas las horas al cambiar la duración y mantiene los recesos', () => {
    const recesos = [{ despuesDeHora: 2, duracionMin: 30 }];
    const antes = generarFranjas({
      horaInicio: '08:00',
      duracionHoraMin: 45,
      cantidadHoras: 3,
      recesos,
    });
    const despues = generarFranjas({
      horaInicio: '08:00',
      duracionHoraMin: 50,
      cantidadHoras: 3,
      recesos,
    });

    expect(antes.map((franja) => franja.horaFin)).toEqual(['08:45', '09:30', '10:45']);
    expect(despues.map((franja) => [franja.horaInicio, franja.horaFin])).toEqual([
      ['08:00', '08:50'],
      ['08:50', '09:40'],
      ['10:10', '11:00'],
    ]);
  });

  it('conserva el orden de cada franja, que es lo que identifica la hora al actualizarla', () => {
    const franjas = generarFranjas({ ...BASE, duracionHoraMin: 40, cantidadHoras: 5 });

    expect(franjas.map((franja) => franja.orden)).toEqual([1, 2, 3, 4, 5]);
  });
});
