import { describe, expect, it, vi } from 'vitest';
import {
  BLOQUEO_ASIGNACION_PERIODO,
  asegurarAsignacionPeriodoNoFinalizada,
  bloquearAsignacionPeriodo,
} from './bloqueo-asignacion-periodo.js';

describe('bloqueo de asignación y periodo', () => {
  it('usa claves lógicas distintas para periodos distintos', async () => {
    const tx = { $executeRaw: vi.fn().mockResolvedValue(1) };

    await bloquearAsignacionPeriodo(tx as never, 'asignacion-1', 'periodo-1');
    await bloquearAsignacionPeriodo(tx as never, 'asignacion-1', 'periodo-2');

    const bloqueos = tx.$executeRaw.mock.calls.filter(
      (llamada) => llamada[1] === BLOQUEO_ASIGNACION_PERIODO,
    );
    expect(bloqueos[0][1]).toBe(BLOQUEO_ASIGNACION_PERIODO);
    expect(bloqueos[0][2]).toBe('asignacion-1:periodo-1');
    expect(bloqueos[1][2]).toBe('asignacion-1:periodo-2');
  });

  it('toma FOR UPDATE para serializar la finalización con una escritura', async () => {
    const tx = { $executeRaw: vi.fn().mockResolvedValue(1) };

    await bloquearAsignacionPeriodo(tx as never, 'asignacion-1', 'periodo-1', 'UPDATE');

    expect(tx.$executeRaw).toHaveBeenCalledTimes(3);
    expect(String(tx.$executeRaw.mock.calls[1][0])).toContain('FOR UPDATE');
    expect(String(tx.$executeRaw.mock.calls[2][0])).toContain('FOR UPDATE');
  });

  it('interpreta ausencia como EN_PROCESO y aísla periodo/asignación', async () => {
    const tx = {
      estado_asignacion_periodo: {
        findUnique: vi
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(
              where.asignacion_curso_id_periodo_academico_id.periodo_academico_id === 'periodo-1'
                ? { estado: 'FINALIZADO' }
                : null,
            ),
          ),
      },
    };

    await expect(
      asegurarAsignacionPeriodoNoFinalizada(tx as never, 'asignacion-1', 'periodo-2'),
    ).resolves.toBeUndefined();
    await expect(
      asegurarAsignacionPeriodoNoFinalizada(tx as never, 'asignacion-1', 'periodo-1'),
    ).rejects.toMatchObject({ status: 409 });
  });
});
