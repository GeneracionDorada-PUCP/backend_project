import { describe, expect, it } from 'vitest';
import { esDiaLectivo } from '../dia-lectivo.js';

describe('esDiaLectivo', () => {
  it('no es lectivo el sábado', () => {
    expect(esDiaLectivo('2026-10-24')).toBe(false);
  });

  it('no es lectivo el domingo', () => {
    expect(esDiaLectivo('2026-10-25')).toBe(false);
  });

  it('es lectivo el lunes', () => {
    expect(esDiaLectivo('2026-10-26')).toBe(true);
  });

  it('es lectivo el viernes', () => {
    expect(esDiaLectivo('2026-10-30')).toBe(true);
  });
});
