import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { transaccionEntregables } from './transaccion-entregables.js';

describe('Conflictos del bloqueo transaccional AC09/AC10', () => {
  it.each([
    ['P2028', undefined],
    ['P2034', undefined],
    ['P2010', '55P03'],
    ['P2010', '40P01'],
  ])('traduce %s / %s a HTTP 409 sin escribir', async (code, pgCode) => {
    const error = new Prisma.PrismaClientKnownRequestError('Conflicto simulado', {
      code: code!,
      clientVersion: '6',
      meta: { code: pgCode },
    });
    const prisma = { $transaction: vi.fn().mockRejectedValue(error) };
    const operacion = vi.fn();
    await expect(
      transaccionEntregables(
        prisma as unknown as PrismaService,
        [{ asignacionCursoId: 'curso', periodoAcademicoId: 'periodo' }],
        operacion,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(operacion).not.toHaveBeenCalled();
  });
  it('propaga otros errores conservando la causa', async () => {
    const error = new Error('Validación o persistencia');
    const prisma = { $transaction: vi.fn().mockRejectedValue(error) };
    await expect(
      transaccionEntregables(
        prisma as unknown as PrismaService,
        [{ asignacionCursoId: 'curso', periodoAcademicoId: 'periodo' }],
        vi.fn(),
      ),
    ).rejects.toBe(error);
  });
});
