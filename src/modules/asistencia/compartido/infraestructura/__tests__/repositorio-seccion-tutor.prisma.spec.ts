import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../../../prisma/prisma.service.js';
import { RepositorioSeccionTutorPrisma } from '../repositorio-seccion-tutor.prisma.js';

/**
 * Pruebas con Prisma simulado: verifican cuántas consultas se hacen, con qué parámetros y cómo se
 * mapean las filas, sin tocar la base de datos.
 */

const SECCION_ID = 'seccion-1';

function crearEntorno() {
  const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };
  const repositorio = new RepositorioSeccionTutorPrisma(prisma as unknown as PrismaService);
  return { prisma, repositorio };
}

/** Reconstruye el SQL de una llamada a `$queryRaw` con plantilla etiquetada. */
function sqlDe(llamada: unknown[]): string {
  return (llamada[0] as readonly string[]).join('?').replace(/\s+/g, ' ').trim();
}

describe('RepositorioSeccionTutorPrisma.buscarSeccionDelTutor', () => {
  it('hace una sola consulta parametrizada filtrando por año ACTIVO y por la cuenta', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.buscarSeccionDelTutor('cuenta-1');

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const llamada = prisma.$queryRaw.mock.calls[0];
    expect(llamada.slice(1)).toEqual(['cuenta-1']);
    const sql = sqlDe(llamada);
    expect(sql).toContain("a.activo = 'ACTIVO'");
    expect(sql).toContain('c.id = ?::uuid');
    expect(sql).toContain('LIMIT 1');
  });

  it('trae si el docente tutor está activo en vez de descartar a los inactivos, para poder decírselo', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.buscarSeccionDelTutor('cuenta-1');

    const sql = sqlDe(prisma.$queryRaw.mock.calls[0]);
    expect(sql).toContain('d.activo AS tutor_activo');
    expect(sql).toContain('JOIN docente d ON d.id = s.tutor_docente_id JOIN');
    expect(sql).not.toContain('d.activo = true');
  });

  it.each([true, false])(
    'devuelve tutorActivo = %s según el docente de la sección',
    async (activo) => {
      const { prisma, repositorio } = crearEntorno();
      prisma.$queryRaw.mockResolvedValue([
        {
          id: SECCION_ID,
          nombre: 'A',
          grado: '3.° de secundaria',
          anio_inicio: '2026-03-01',
          anio_fin: '2026-12-20',
          tutor_activo: activo,
        },
      ]);

      const seccion = await repositorio.buscarSeccionDelTutor('cuenta-1');

      expect(seccion?.tutorActivo).toBe(activo);
    },
  );

  it('ordena por año descendente antes de LIMIT 1 para elegir siempre la misma sección', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.buscarSeccionDelTutor('cuenta-1');

    expect(sqlDe(prisma.$queryRaw.mock.calls[0])).toContain('ORDER BY a.anio DESC LIMIT 1');
  });

  it('devuelve la sección con el nombre del grado', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.$queryRaw.mockResolvedValue([
      {
        id: SECCION_ID,
        nombre: 'A',
        grado: '3.° de secundaria',
        anio_inicio: '2026-03-01',
        anio_fin: '2026-12-20',
      },
    ]);

    expect(await repositorio.buscarSeccionDelTutor('cuenta-1')).toEqual({
      id: SECCION_ID,
      nombre: 'A',
      grado: '3.° de secundaria',
      anioInicio: '2026-03-01',
      anioFin: '2026-12-20',
    });
  });

  it('trae los límites del año escolar en la misma consulta, como texto AAAA-MM-DD', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.buscarSeccionDelTutor('cuenta-1');

    const sql = sqlDe(prisma.$queryRaw.mock.calls[0]);
    expect(sql).toContain("to_char(a.fecha_inicio, 'YYYY-MM-DD') AS anio_inicio");
    expect(sql).toContain("to_char(a.fecha_fin, 'YYYY-MM-DD') AS anio_fin");
  });

  it('devuelve null si la cuenta no tutorea ninguna sección', async () => {
    const { repositorio } = crearEntorno();

    expect(await repositorio.buscarSeccionDelTutor('cuenta-1')).toBeNull();
  });
});
