import { describe, expect, it } from 'vitest';
import { formatearLinea } from '../formato-linea.js';

const base = { timestamp: '2026-11-11 08:00:00', level: 'info', message: 'arrancó' };

describe('formatearLinea', () => {
  it('muestra la hora, la inicial del nivel y el mensaje', () => {
    expect(formatearLinea(base)).toBe('2026-11-11 08:00:00 - [I] arrancó');
  });

  it('agrega el contexto entre corchetes cuando lo hay', () => {
    expect(formatearLinea({ ...base, context: 'PrismaService' })).toBe(
      '2026-11-11 08:00:00 - [I] [PrismaService] arrancó',
    );
  });

  it('agrega la pila en una línea aparte cuando la hay', () => {
    expect(formatearLinea({ ...base, level: 'error', stack: 'Error: x\n  at y' })).toBe(
      '2026-11-11 08:00:00 - [E] arrancó\nError: x\n  at y',
    );
  });

  it('un mensaje que es un objeto se escribe legible y no como [object Object]', () => {
    const linea = formatearLinea({ ...base, message: { codigo: 7, detalle: 'x' } });

    expect(linea).not.toContain('[object Object]');
    expect(linea).toContain('codigo');
    expect(linea).toContain('7');
  });

  it('un mensaje que es un error muestra su texto', () => {
    expect(formatearLinea({ ...base, message: new Error('se cayó') })).toContain('se cayó');
  });
});
