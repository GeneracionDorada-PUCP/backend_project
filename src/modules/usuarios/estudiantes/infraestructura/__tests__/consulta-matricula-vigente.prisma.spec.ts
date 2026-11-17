/**
 * @description Pruebas de la lectura de matrículas vigentes: una consulta por el año activo y otra por las
 * matrículas pendientes o confirmadas de los estudiantes pedidos en ese año.
 */
import { estado_anio_escolar, estado_matricula } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ConsultaMatriculaVigentePrisma } from '../consulta-matricula-vigente.prisma.js';

function crear(anioActivo: { id: string } | null, matriculas: { estudiante_id: string }[]) {
  const anioFindFirst = vi.fn().mockResolvedValue(anioActivo);
  const matriculaFindMany = vi.fn().mockResolvedValue(matriculas);
  const consulta = new ConsultaMatriculaVigentePrisma({
    anio_escolar: { findFirst: anioFindFirst },
    matricula: { findMany: matriculaFindMany },
  } as never);
  return { consulta, anioFindFirst, matriculaFindMany };
}

describe('ConsultaMatriculaVigentePrisma', () => {
  it('CA-68: sin año escolar activo no hay año activo y no consulta matrículas', async () => {
    const { consulta, matriculaFindMany } = crear(null, []);

    const resultado = await consulta.deEstudiantes(['e1']);

    expect(resultado.hayAnioActivo).toBe(false);
    expect(matriculaFindMany).not.toHaveBeenCalled();
  });

  it('CA-68: devuelve los estudiantes con matrícula pendiente o confirmada en el año activo', async () => {
    const { consulta, anioFindFirst, matriculaFindMany } = crear({ id: 'anio-1' }, [
      { estudiante_id: 'e1' },
    ]);

    const resultado = await consulta.deEstudiantes(['e1', 'e2']);

    expect(anioFindFirst.mock.calls[0][0].where).toEqual({ activo: estado_anio_escolar.ACTIVO });
    expect(matriculaFindMany.mock.calls[0][0].where).toEqual({
      anio_escolar_id: 'anio-1',
      estudiante_id: { in: ['e1', 'e2'] },
      estado: { in: [estado_matricula.PENDIENTE, estado_matricula.CONFIRMADA] },
    });
    expect(resultado.hayAnioActivo).toBe(true);
    expect([...resultado.vigentes]).toEqual(['e1']);
  });

  it('CA-68: con lista vacía no consulta nada', async () => {
    const { consulta, anioFindFirst } = crear({ id: 'anio-1' }, []);

    const resultado = await consulta.deEstudiantes([]);

    expect(anioFindFirst).not.toHaveBeenCalled();
    expect(resultado.vigentes.size).toBe(0);
  });
});
