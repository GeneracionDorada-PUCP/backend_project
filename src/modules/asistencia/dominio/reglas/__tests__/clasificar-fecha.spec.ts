import { describe, expect, it } from 'vitest';
import { clasificarFecha } from '../clasificar-fecha.js';

const HOY = '2026-10-26'; // lunes

describe('clasificarFecha', () => {
  it('un sábado pasado no tiene clases', () => {
    expect(clasificarFecha('2026-10-24', HOY)).toBe('SIN_CLASES');
  });

  it('un sábado futuro tampoco tiene clases', () => {
    expect(clasificarFecha('2026-10-31', HOY)).toBe('SIN_CLASES');
  });

  it('un día lectivo posterior a hoy es futuro', () => {
    expect(clasificarFecha('2026-10-27', HOY)).toBe('FUTURO');
  });

  it('la fecha de hoy es hoy', () => {
    expect(clasificarFecha(HOY, HOY)).toBe('HOY');
  });

  it('un día lectivo anterior a hoy es pasado', () => {
    expect(clasificarFecha('2026-10-23', HOY)).toBe('PASADO');
  });

  it('un fin de semana que coincide con hoy sigue sin tener clases', () => {
    expect(clasificarFecha('2026-10-25', '2026-10-25')).toBe('SIN_CLASES');
  });
});
