import { describe, expect, it } from 'vitest';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ReglasMatriculaService } from './reglas-matricula.service.js';

const GRADOS = [
  { id: 'g1', nombre: '1.º de secundaria' },
  { id: 'g2', nombre: '2.º de secundaria' },
  { id: 'g5', nombre: '5.º de secundaria' },
];

describe('ReglasMatriculaService.siguienteEn (AD-H01)', () => {
  const reglas = new ReglasMatriculaService({} as PrismaService);

  it('devuelve el grado siguiente de la secuencia', () => {
    expect(reglas.siguienteEn(GRADOS, 'g1')?.id).toBe('g2');
  });

  it('devuelve null para el último grado (culmina la secundaria)', () => {
    expect(reglas.siguienteEn(GRADOS, 'g5')).toBeNull();
  });

  it('devuelve null si el grado no está en la lista', () => {
    expect(reglas.siguienteEn(GRADOS, 'x')).toBeNull();
  });
});
