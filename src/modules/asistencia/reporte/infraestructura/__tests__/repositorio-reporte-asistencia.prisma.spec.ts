import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../../../prisma/prisma.service.js';
import { RepositorioReporteAsistenciaPrisma } from '../repositorio-reporte-asistencia.prisma.js';

/**
 * Pruebas con Prisma simulado: verifican cuántas consultas se hacen, con qué parámetros y cómo se
 * mapean las filas, sin tocar la base de datos.
 */

const SECCION_ID = 'seccion-1';
const PERIODO_ID = 'periodo-2';

function crearEntorno() {
  const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };
  const repositorio = new RepositorioReporteAsistenciaPrisma(prisma as unknown as PrismaService);
  return { prisma, repositorio };
}

/** Reconstruye el SQL de una llamada a `$queryRaw` con plantilla etiquetada. */
function sqlDe(llamada: unknown[]): string {
  return (llamada[0] as readonly string[]).join('?').replace(/\s+/g, ' ').trim();
}

const ALUMNO_1 = {
  matricula_id: 'm1',
  nombres: 'Aaron',
  apellido_paterno: 'Huarote',
  apellido_materno: null,
  dni: '111',
};
const ALUMNO_2 = {
  matricula_id: 'm2',
  nombres: 'Leo',
  apellido_paterno: 'Unda',
  apellido_materno: 'Rojas',
  dni: '222',
};
const SIN_REGISTRO = { fecha: null, estado: null, observacion: null, motivo: null };

describe('RepositorioReporteAsistenciaPrisma.listarPeriodosDeLaSeccion', () => {
  it('hace una sola consulta con los periodos del año de la sección, ordenados', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.listarPeriodosDeLaSeccion(SECCION_ID);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const llamada = prisma.$queryRaw.mock.calls[0];
    expect(llamada.slice(1)).toEqual([SECCION_ID]);
    const sql = sqlDe(llamada);
    expect(sql).toContain('JOIN seccion_grado_anio s ON s.anio_escolar_id = pa.anio_escolar_id');
    expect(sql).toContain('s.id = ?::uuid');
    expect(sql).toContain('ORDER BY pa.orden');
    expect(sql).toContain("to_char(pa.fecha_inicio, 'YYYY-MM-DD') AS inicio");
    expect(sql).toContain("to_char(pa.fecha_fin, 'YYYY-MM-DD') AS fin");
  });

  it('mapea las filas a periodos', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.$queryRaw.mockResolvedValue([
      { id: 'p1', orden: 1, inicio: '2026-03-01', fin: '2026-04-30' },
      { id: 'p2', orden: 2, inicio: '2026-05-01', fin: '2026-06-28' },
    ]);

    expect(await repositorio.listarPeriodosDeLaSeccion(SECCION_ID)).toEqual([
      { id: 'p1', orden: 1, inicio: '2026-03-01', fin: '2026-04-30' },
      { id: 'p2', orden: 2, inicio: '2026-05-01', fin: '2026-06-28' },
    ]);
  });
});

describe('RepositorioReporteAsistenciaPrisma.leerAsistenciaDelPeriodo', () => {
  it('hace una sola consulta con alumnos confirmados, sus registros del periodo y su justificación', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.leerAsistenciaDelPeriodo(SECCION_ID, PERIODO_ID);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const llamada = prisma.$queryRaw.mock.calls[0];
    expect(llamada.slice(1)).toEqual([PERIODO_ID, SECCION_ID]);
    const sql = sqlDe(llamada);
    expect(sql).toContain("m.estado = 'CONFIRMADA'");
    expect(sql).toContain('e.fecha_eliminacion IS NULL');
    expect(sql).toContain('pa.id = ?::uuid AND pa.anio_escolar_id = s.anio_escolar_id');
    expect(sql).toContain('LEFT JOIN registro_asistencia r ON r.matricula_id = m.id');
    expect(sql).toContain('r.fecha BETWEEN pa.fecha_inicio AND pa.fecha_fin');
    expect(sql).toContain('LEFT JOIN justificacion j ON j.registro_asistencia_id = r.id');
    expect(sql).toContain(
      'ORDER BY p.apellido_paterno, p.apellido_materno, p.nombres, m.id, r.fecha',
    );
  });

  it('un alumno sin registros produce al alumno y ningún registro', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.$queryRaw.mockResolvedValue([{ ...ALUMNO_1, ...SIN_REGISTRO }]);

    expect(await repositorio.leerAsistenciaDelPeriodo(SECCION_ID, PERIODO_ID)).toEqual({
      alumnos: [
        {
          matriculaId: 'm1',
          nombres: 'Aaron',
          apellidoPaterno: 'Huarote',
          apellidoMaterno: null,
          dni: '111',
        },
      ],
      registros: [],
    });
  });

  it('varios registros de un alumno producen un solo alumno y se conserva el orden', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.$queryRaw.mockResolvedValue([
      { ...ALUMNO_1, fecha: '2026-05-04', estado: 'PRESENTE', observacion: null, motivo: null },
      {
        ...ALUMNO_1,
        fecha: '2026-05-05',
        estado: 'AUSENTE',
        observacion: 'Llamó la madre',
        motivo: 'ENFERMEDAD',
      },
      { ...ALUMNO_2, ...SIN_REGISTRO },
    ]);

    const asistencia = await repositorio.leerAsistenciaDelPeriodo(SECCION_ID, PERIODO_ID);

    expect(asistencia.alumnos.map((alumno) => alumno.matriculaId)).toEqual(['m1', 'm2']);
    expect(asistencia.registros).toEqual([
      {
        matriculaId: 'm1',
        fecha: '2026-05-04',
        estado: 'PRESENTE',
        observacion: null,
        motivoJustificacion: null,
      },
      {
        matriculaId: 'm1',
        fecha: '2026-05-05',
        estado: 'AUSENTE',
        observacion: 'Llamó la madre',
        motivoJustificacion: 'ENFERMEDAD',
      },
    ]);
  });

  it('un periodo ajeno al año de la sección no devuelve filas', async () => {
    const { repositorio } = crearEntorno();

    expect(await repositorio.leerAsistenciaDelPeriodo(SECCION_ID, PERIODO_ID)).toEqual({
      alumnos: [],
      registros: [],
    });
  });
});

describe('RepositorioReporteAsistenciaPrisma.leerAsistenciaDelAnio', () => {
  it('hace una sola consulta con el rango del primer inicio al último fin de los periodos del año', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.leerAsistenciaDelAnio(SECCION_ID);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const llamada = prisma.$queryRaw.mock.calls[0];
    expect(llamada.slice(1)).toEqual([SECCION_ID]);
    const sql = sqlDe(llamada);
    expect(sql).toContain("m.estado = 'CONFIRMADA'");
    expect(sql).toContain('min(fecha_inicio) AS desde');
    expect(sql).toContain('max(fecha_fin) AS hasta');
    expect(sql).toContain('pa.anio_escolar_id = s.anio_escolar_id');
    expect(sql).toContain('r.fecha BETWEEN pa.desde AND pa.hasta');
    expect(sql).toContain('LEFT JOIN justificacion j ON j.registro_asistencia_id = r.id');
  });

  it('mapea las filas igual que la lectura de un periodo', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.$queryRaw.mockResolvedValue([
      { ...ALUMNO_2, fecha: '2026-09-08', estado: 'TARDANZA', observacion: null, motivo: null },
    ]);

    const asistencia = await repositorio.leerAsistenciaDelAnio(SECCION_ID);

    expect(asistencia.alumnos).toHaveLength(1);
    expect(asistencia.registros).toEqual([
      {
        matriculaId: 'm2',
        fecha: '2026-09-08',
        estado: 'TARDANZA',
        observacion: null,
        motivoJustificacion: null,
      },
    ]);
  });
});
