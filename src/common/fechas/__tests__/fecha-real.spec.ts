import { describe, expect, it } from 'vitest';
import { esFechaReal } from '../fecha-real.js';

describe('esFechaReal', () => {
  it.each(['2026-10-26', '2026-01-01', '2026-12-31', '2028-02-29', '2026-02-28'])(
    'acepta %s: es una fecha que existe en el calendario',
    (fecha) => {
      expect(esFechaReal(fecha)).toBe(true);
    },
  );

  it.each([
    ['un día que no existe en ese mes', '2026-02-30'],
    ['el 29 de febrero de un año no bisiesto', '2026-02-29'],
    ['el día 31 de un mes de 30 días', '2026-04-31'],
    ['un mes mayor que 12', '2026-13-01'],
    ['el mes 0', '2026-00-10'],
    ['el día 0', '2026-10-00'],
    ['un texto cualquiera', 'basura'],
    ['una cadena vacía', ''],
    ['el año con dos dígitos', '26-10-26'],
    ['una fecha con hora', '2026-10-26T10:00:00Z'],
    ['una fecha con espacios alrededor', ' 2026-10-26 '],
    ['otro orden de las partes', '26/10/2026'],
  ])('rechaza %s', (_motivo, fecha) => {
    expect(esFechaReal(fecha)).toBe(false);
  });
});
