import { describe, expect, it } from 'vitest';
import { normalizarObservacion } from '../normalizar-observacion.js';

describe('normalizarObservacion', () => {
  it('recorta los espacios alrededor del texto', () => {
    expect(normalizarObservacion('  Llegó tarde  ')).toBe('Llegó tarde');
  });

  it.each([['   '], [''], [null], [undefined]])('%j se guarda como null', (texto) => {
    expect(normalizarObservacion(texto)).toBeNull();
  });
});
