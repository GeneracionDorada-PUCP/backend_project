import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CodigoErrorAsistencia } from '../../dominio/errores/codigo-error-asistencia.js';
import { ErrorAsistencia } from '../../dominio/errores/error-asistencia.js';
import { RepositorioAsistenciaPrisma } from '../repositorio-asistencia.prisma.js';

/**
 * Pruebas con Prisma simulado: verifican cuántas consultas se hacen, con qué parámetros y cómo se
 * mapean las filas, sin tocar la base de datos.
 */

const SECCION_ID = 'seccion-1';
const FECHA = '2027-03-16';
const FECHA_DB = new Date('2027-03-16T00:00:00.000Z');

function crearEntorno() {
  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn().mockResolvedValue([]),
    registro_asistencia: {
      findMany: vi.fn().mockResolvedValue([]),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
      update: vi.fn().mockResolvedValue({}),
    },
  };
  const repositorio = new RepositorioAsistenciaPrisma(prisma as unknown as PrismaService);
  return { prisma, repositorio };
}

/** Reconstruye el SQL de una llamada a `$queryRaw` con plantilla etiquetada. */
function sqlDe(llamada: unknown[]): string {
  return (llamada[0] as readonly string[]).join('?').replace(/\s+/g, ' ').trim();
}

function errorP2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('registro duplicado', {
    code: 'P2002',
    clientVersion: 'prueba',
  });
}

describe('RepositorioAsistenciaPrisma.buscarSeccionDelTutor', () => {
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

  it('exige que el docente tutor esté activo', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.buscarSeccionDelTutor('cuenta-1');

    expect(sqlDe(prisma.$queryRaw.mock.calls[0])).toContain(
      'JOIN docente d ON d.id = s.tutor_docente_id AND d.activo = true',
    );
  });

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

describe('RepositorioAsistenciaPrisma.listarAlumnosConfirmados', () => {
  it('hace una sola consulta con matrícula CONFIRMADA, sin estudiantes eliminados y ordenada', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.listarAlumnosConfirmados(SECCION_ID);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const llamada = prisma.$queryRaw.mock.calls[0];
    expect(llamada.slice(1)).toEqual([SECCION_ID]);
    const sql = sqlDe(llamada);
    expect(sql).toContain('m.seccion_grado_anio_id = ?::uuid');
    expect(sql).toContain("m.estado = 'CONFIRMADA'");
    expect(sql).toContain('e.fecha_eliminacion IS NULL');
    expect(sql).toContain('ORDER BY p.apellido_paterno, p.apellido_materno, p.nombres');
  });

  it('mapea las filas a alumnos confirmados', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.$queryRaw.mockResolvedValue([
      {
        matricula_id: 'm1',
        nombres: 'Ana',
        apellido_paterno: 'Quispe',
        apellido_materno: 'Rojas',
        dni: '70000001',
      },
      {
        matricula_id: 'm2',
        nombres: 'Luis',
        apellido_paterno: 'Soto',
        apellido_materno: null,
        dni: '70000002',
      },
    ]);

    expect(await repositorio.listarAlumnosConfirmados(SECCION_ID)).toEqual([
      {
        matriculaId: 'm1',
        nombres: 'Ana',
        apellidoPaterno: 'Quispe',
        apellidoMaterno: 'Rojas',
        dni: '70000001',
      },
      {
        matriculaId: 'm2',
        nombres: 'Luis',
        apellidoPaterno: 'Soto',
        apellidoMaterno: null,
        dni: '70000002',
      },
    ]);
  });

  it('devuelve una lista vacía si la sección no tiene alumnos confirmados', async () => {
    const { repositorio } = crearEntorno();

    expect(await repositorio.listarAlumnosConfirmados(SECCION_ID)).toEqual([]);
  });
});

describe('RepositorioAsistenciaPrisma.listarRegistros', () => {
  it('hace una sola consulta con select mínimo, filtrando por sección y fecha', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.listarRegistros(SECCION_ID, FECHA);

    expect(prisma.registro_asistencia.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.registro_asistencia.findMany).toHaveBeenCalledWith({
      where: { fecha: FECHA_DB, matricula: { seccion_grado_anio_id: SECCION_ID } },
      select: { matricula_id: true, estado: true, observacion: true },
    });
  });

  it('mapea los registros guardados', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.registro_asistencia.findMany.mockResolvedValue([
      { matricula_id: 'm1', estado: 'TARDANZA', observacion: 'Bus retrasado' },
      { matricula_id: 'm2', estado: 'PRESENTE', observacion: null },
    ]);

    expect(await repositorio.listarRegistros(SECCION_ID, FECHA)).toEqual([
      { matriculaId: 'm1', estado: 'TARDANZA', observacion: 'Bus retrasado' },
      { matriculaId: 'm2', estado: 'PRESENTE', observacion: null },
    ]);
  });
});

describe('RepositorioAsistenciaPrisma.crearRegistros', () => {
  it('inserta todos los registros con un solo createMany y sin skipDuplicates', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.crearRegistros(FECHA, [
      { matriculaId: 'm1', estado: 'PRESENTE' },
      { matriculaId: 'm2', estado: 'AUSENTE', observacion: 'Enfermo' },
    ]);

    expect(prisma.registro_asistencia.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.registro_asistencia.createMany).toHaveBeenCalledWith({
      data: [
        { matricula_id: 'm1', fecha: FECHA_DB, estado: 'PRESENTE', observacion: null },
        { matricula_id: 'm2', fecha: FECHA_DB, estado: 'AUSENTE', observacion: 'Enfermo' },
      ],
    });
  });

  it('traduce la violación de unicidad a REGISTRO_YA_EXISTE', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.registro_asistencia.createMany.mockRejectedValue(errorP2002());

    const error = await repositorio
      .crearRegistros(FECHA, [{ matriculaId: 'm1', estado: 'PRESENTE' }])
      .catch((fallo: unknown) => fallo);

    expect(error).toBeInstanceOf(ErrorAsistencia);
    expect((error as ErrorAsistencia).codigo).toBe(CodigoErrorAsistencia.REGISTRO_YA_EXISTE);
  });

  it('deja pasar sin cambios cualquier otro error', async () => {
    const { prisma, repositorio } = crearEntorno();
    const inesperado = new Error('conexión perdida');
    prisma.registro_asistencia.createMany.mockRejectedValue(inesperado);

    await expect(
      repositorio.crearRegistros(FECHA, [{ matriculaId: 'm1', estado: 'PRESENTE' }]),
    ).rejects.toBe(inesperado);
  });
});

describe('RepositorioAsistenciaPrisma.corregirRegistros', () => {
  it('no abre transacción si el plan no tiene nada que escribir', async () => {
    const { prisma, repositorio } = crearEntorno();

    await repositorio.corregirRegistros(FECHA, { crear: [], actualizar: [] });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.registro_asistencia.update).not.toHaveBeenCalled();
    expect(prisma.registro_asistencia.createMany).not.toHaveBeenCalled();
  });

  it('abre una sola transacción con un update por fila cambiada y un createMany para las altas', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.registro_asistencia.update
      .mockReturnValueOnce('update-1')
      .mockReturnValueOnce('update-2');
    prisma.registro_asistencia.createMany.mockReturnValue('alta');

    await repositorio.corregirRegistros(FECHA, {
      crear: [{ matriculaId: 'm3', estado: 'PRESENTE', observacion: null }],
      actualizar: [
        { matriculaId: 'm1', estado: 'TARDANZA' },
        { matriculaId: 'm2', observacion: 'Con permiso' },
      ],
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).toHaveBeenCalledWith(['update-1', 'update-2', 'alta']);
    expect(prisma.registro_asistencia.update).toHaveBeenCalledTimes(2);
    expect(prisma.registro_asistencia.update).toHaveBeenNthCalledWith(1, {
      where: { matricula_id_fecha: { matricula_id: 'm1', fecha: FECHA_DB } },
      data: { estado: 'TARDANZA', fecha_modificacion: expect.any(Date) },
    });
    expect(prisma.registro_asistencia.update).toHaveBeenNthCalledWith(2, {
      where: { matricula_id_fecha: { matricula_id: 'm2', fecha: FECHA_DB } },
      data: { observacion: 'Con permiso', fecha_modificacion: expect.any(Date) },
    });
    expect(prisma.registro_asistencia.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.registro_asistencia.createMany).toHaveBeenCalledWith({
      data: [{ matricula_id: 'm3', fecha: FECHA_DB, estado: 'PRESENTE', observacion: null }],
    });
  });

  it('no hace createMany si no hay altas', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.registro_asistencia.update.mockReturnValue('update-1');

    await repositorio.corregirRegistros(FECHA, {
      crear: [],
      actualizar: [{ matriculaId: 'm1', estado: 'AUSENTE', observacion: null }],
    });

    expect(prisma.registro_asistencia.createMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledWith(['update-1']);
    expect(prisma.registro_asistencia.update).toHaveBeenCalledWith({
      where: { matricula_id_fecha: { matricula_id: 'm1', fecha: FECHA_DB } },
      data: { estado: 'AUSENTE', observacion: null, fecha_modificacion: expect.any(Date) },
    });
  });

  it('traduce la violación de unicidad de la transacción a REGISTRO_YA_EXISTE', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.$transaction.mockRejectedValue(errorP2002());

    const error = await repositorio
      .corregirRegistros(FECHA, {
        crear: [{ matriculaId: 'm3', estado: 'PRESENTE', observacion: null }],
        actualizar: [],
      })
      .catch((fallo: unknown) => fallo);

    expect(error).toBeInstanceOf(ErrorAsistencia);
    expect((error as ErrorAsistencia).codigo).toBe(CodigoErrorAsistencia.REGISTRO_YA_EXISTE);
  });

  it('deja pasar sin cambios cualquier otro error de la transacción', async () => {
    const { prisma, repositorio } = crearEntorno();
    const inesperado = new Error('conexión perdida');
    prisma.$transaction.mockRejectedValue(inesperado);

    await expect(
      repositorio.corregirRegistros(FECHA, {
        crear: [{ matriculaId: 'm3', estado: 'PRESENTE', observacion: null }],
        actualizar: [],
      }),
    ).rejects.toBe(inesperado);
  });

  it('abre la transacción con solo altas', async () => {
    const { prisma, repositorio } = crearEntorno();
    prisma.registro_asistencia.createMany.mockReturnValue('alta');

    await repositorio.corregirRegistros(FECHA, {
      crear: [{ matriculaId: 'm3', estado: 'TARDANZA', observacion: 'Tráfico' }],
      actualizar: [],
    });

    expect(prisma.registro_asistencia.update).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledWith(['alta']);
  });
});
