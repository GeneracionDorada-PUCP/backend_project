import { describe, expect, it } from 'vitest';
import { clasificarFecha } from '../clasificar-fecha.js';

const HOY = '2026-10-26'; // lunes
const ANIO = { inicio: '2026-03-01', fin: '2026-12-20' };

describe('clasificarFecha', () => {
  it('un sábado pasado no tiene clases', () => {
    expect(clasificarFecha('2026-10-24', HOY, ANIO)).toBe('SIN_CLASES');
  });

  it('un sábado futuro tampoco tiene clases', () => {
    expect(clasificarFecha('2026-10-31', HOY, ANIO)).toBe('SIN_CLASES');
  });

  it('un día lectivo posterior a hoy es futuro', () => {
    expect(clasificarFecha('2026-10-27', HOY, ANIO)).toBe('FUTURO');
  });

  it('la fecha de hoy es hoy', () => {
    expect(clasificarFecha(HOY, HOY, ANIO)).toBe('HOY');
  });

  it('un día lectivo anterior a hoy es pasado', () => {
    expect(clasificarFecha('2026-10-23', HOY, ANIO)).toBe('PASADO');
  });

  it('un fin de semana que coincide con hoy sigue sin tener clases', () => {
    expect(clasificarFecha('2026-10-25', '2026-10-25', ANIO)).toBe('SIN_CLASES');
  });

  describe('límites del año escolar', () => {
    it('un día lectivo anterior al inicio está fuera del año', () => {
      expect(clasificarFecha('2026-02-27', '2026-03-02', ANIO)).toBe('FUERA_DEL_ANIO');
    });

    it('un día lectivo posterior al fin está fuera del año', () => {
      expect(clasificarFecha('2026-12-21', '2026-12-21', ANIO)).toBe('FUERA_DEL_ANIO');
    });

    it('el primer día del año escolar cuenta como dentro y el anterior como fuera', () => {
      const anio = { inicio: '2026-03-02', fin: '2026-12-18' }; // lunes y viernes
      expect(clasificarFecha('2026-03-02', '2026-03-03', anio)).toBe('PASADO');
      expect(clasificarFecha('2026-02-27', '2026-03-03', anio)).toBe('FUERA_DEL_ANIO');
    });

    it('el último día del año escolar cuenta como dentro y el siguiente como fuera', () => {
      const anio = { inicio: '2026-03-02', fin: '2026-12-18' };
      expect(clasificarFecha('2026-12-18', '2026-12-18', anio)).toBe('HOY');
      expect(clasificarFecha('2026-12-21', '2026-12-18', anio)).toBe('FUERA_DEL_ANIO');
    });

    it('un sábado fuera del año es FUERA_DEL_ANIO y no SIN_CLASES', () => {
      expect(clasificarFecha('2026-02-28', HOY, ANIO)).toBe('FUERA_DEL_ANIO');
      expect(clasificarFecha('2026-12-26', HOY, ANIO)).toBe('FUERA_DEL_ANIO');
    });

    it('un sábado dentro del año sigue siendo SIN_CLASES', () => {
      expect(clasificarFecha('2026-03-07', HOY, ANIO)).toBe('SIN_CLASES');
    });

    it('una fecha futura fuera del año prevalece sobre FUTURO', () => {
      expect(clasificarFecha('2027-03-15', HOY, ANIO)).toBe('FUERA_DEL_ANIO');
    });
  });
});
