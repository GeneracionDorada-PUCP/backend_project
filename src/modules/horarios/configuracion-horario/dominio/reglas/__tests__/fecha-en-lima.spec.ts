import { describe, expect, it } from 'vitest';
import { fechaEnLima } from '../fecha-en-lima.js';

describe('fechaEnLima', () => {
  it('devuelve la fecha calendario de Lima en formato AAAA-MM-DD', () => {
    expect(fechaEnLima(new Date('2026-10-20T15:00:00Z'))).toBe('2026-10-20');
  });

  it('cuenta aún como el día anterior cuando en UTC ya cambió de día', () => {
    // 03:00 UTC del 21 son las 22:00 del 20 en Lima (UTC-5).
    expect(fechaEnLima(new Date('2026-10-21T03:00:00Z'))).toBe('2026-10-20');
  });

  it('cambia de día a la medianoche de Lima', () => {
    expect(fechaEnLima(new Date('2026-10-21T05:00:00Z'))).toBe('2026-10-21');
  });
});
