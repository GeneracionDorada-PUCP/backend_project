import { describe, expect, it } from 'vitest';
import { estado_periodo, tipo_registro } from '@prisma/client';
import type { DatosLibretaNotas } from '../libreta-notas.types.js';
import { consolidarLibreta } from './consolidar-libreta.js';

function crearDatos(): DatosLibretaNotas {
  const periodos = [1, 2, 3, 4].map((orden) => ({ id: `p${orden}`, orden, estado: orden === 2 ? estado_periodo.ABIERTO : estado_periodo.CERRADO }));
  const entregables = [
    { id: 'e1', asignacionCursoId: 'a1', periodoId: 'p1', titulo: 'Tarea 1', descripcion: null, padreId: null, peso: 50, estado: 'HABILITADO', evidencia: { estado: 'CALIFICADA' as const, nota: 18, nivel: null } },
    { id: 'e2', asignacionCursoId: 'a1', periodoId: 'p2', titulo: 'Tarea 2', descripcion: null, padreId: null, peso: 100, estado: 'HABILITADO', evidencia: null },
    { id: 'e3', asignacionCursoId: 'a1', periodoId: 'p3', titulo: 'Tarea 3', descripcion: null, padreId: null, peso: 100, estado: 'HABILITADO', evidencia: null },
    { id: 'e4', asignacionCursoId: 'a1', periodoId: 'p4', titulo: 'Tarea 4', descripcion: null, padreId: null, peso: 100, estado: 'HABILITADO', evidencia: null },
  ];
  return {
    anioEscolar: { id: 'year', anio: 2026 },
    matricula: { id: 'm1', estudianteId: 's1', codigo: '001', nombre: 'Estudiante', seccion: 'A', grado: '1' },
    periodos,
    tipoRegistro: tipo_registro.CUANTITATIVO,
    equivalencias: [],
    cursos: [{ asignacionCursoId: 'a1', nombre: 'Matemática', docente: 'Docente', entregables }],
  };
}

describe('consolidarLibreta', () => {
  it('calcula bimestres, final solo con cuatro resultados y pendientes solo en el periodo abierto', () => {
    const [curso] = consolidarLibreta(crearDatos());
    expect(curso?.periodos.map((p) => p.resultado)).toEqual([18, null, null, null]);
    expect(curso?.resultadoFinal).toBeNull();
    expect(curso?.entregables.map((e) => e.estadoResultado)).toEqual(['CALIFICADO', 'PENDIENTE', 'SIN_REGISTRO', 'SIN_REGISTRO']);
  });

  it('promedia los cuatro resultados y presenta el final con un decimal', () => {
    const datos = crearDatos();
    datos.cursos[0]!.entregables.forEach((entregable, i) => {
      entregable.evidencia = { estado: 'CALIFICADA', nota: [18, 17, 16, 18][i]!, nivel: null };
    });
    const [curso] = consolidarLibreta(datos);
    expect(curso?.resultadoFinal).toBe(17.3);
  });
});
