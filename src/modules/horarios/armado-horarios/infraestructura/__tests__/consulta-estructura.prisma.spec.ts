import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { ConsultaEstructuraPrisma } from '../consulta-estructura.prisma.js';

describe('ConsultaEstructuraPrisma.cursosDelGrado', () => {
  it('lee los cursos del grado para el año de la sección en una sola consulta', async () => {
    const queryRaw = vi.fn().mockResolvedValue([
      { id: 'c1', nombre: 'Álgebra', horas_semanas: 4 },
      { id: 'c2', nombre: 'Historia', horas_semanas: 3 },
    ]);
    const consulta = new ConsultaEstructuraPrisma({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    const cursos = await consulta.cursosDelGrado('grado-1', 'anio-2026');

    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls[0]?.slice(1)).toEqual(['anio-2026', 'grado-1']);
    expect(cursos).toEqual([
      { componenteId: 'c1', nombre: 'Álgebra', horasSemanales: 4 },
      { componenteId: 'c2', nombre: 'Historia', horasSemanales: 3 },
    ]);
  });
});
