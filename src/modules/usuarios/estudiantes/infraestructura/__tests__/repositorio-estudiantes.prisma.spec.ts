/**
 * @description Pruebas del repositorio de estudiantes: las consultas que se hacen a Prisma y la escritura de cambios.
 */
import { describe, expect, it, vi } from 'vitest';
import { RepositorioEstudiantesPrisma } from '../repositorio-estudiantes.prisma.js';

function registro(id = 'est-1', eliminado: Date | null = null) {
  return {
    id,
    codigo_estudiante: `EST-${id}`,
    fecha_creacion: new Date('2026-01-01'),
    fecha_modificacion: new Date('2026-01-01'),
    fecha_eliminacion: eliminado,
    persona: {
      id: 'persona-1',
      nombres: 'Lucía',
      apellido_paterno: 'Rojas',
      apellido_materno: null,
      dni: '12345678',
    },
    estudiante_apoderado: [],
  };
}

function crear(registros: object[] = [registro()]) {
  const prisma = {
    estudiante: {
      findMany: vi.fn().mockResolvedValue(registros),
      findUnique: vi.fn().mockResolvedValue(registros[0] ?? null),
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({}),
    },
    persona: { findFirst: vi.fn().mockResolvedValue(null), update: vi.fn() },
    apoderado: { findUnique: vi.fn().mockResolvedValue(null) },
    estudiante_apoderado: { upsert: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((operacion: (tx: unknown) => Promise<void>) =>
    operacion(prisma),
  );
  return { repositorio: new RepositorioEstudiantesPrisma(prisma as never), prisma };
}

describe('RepositorioEstudiantesPrisma.listar', () => {
  it('por defecto lista los no eliminados, ordenados por apellidos y nombres', async () => {
    const { repositorio, prisma } = crear();

    const lista = await repositorio.listar();

    expect(lista).toHaveLength(1);
    const consulta = prisma.estudiante.findMany.mock.calls[0][0];
    expect(consulta.where).toEqual({ fecha_eliminacion: null });
    expect(consulta.orderBy).toEqual([
      { persona: { apellido_paterno: 'asc' } },
      { persona: { apellido_materno: 'asc' } },
      { persona: { nombres: 'asc' } },
    ]);
  });

  it('activo=false lista los eliminados', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.listar({ activo: false });

    expect(prisma.estudiante.findMany.mock.calls[0][0].where).toEqual({
      fecha_eliminacion: { not: null },
    });
  });

  it('busca por código, nombres, apellidos o DNI sin distinguir mayúsculas', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.listar({ buscar: ' Rojas ' });

    expect(prisma.estudiante.findMany.mock.calls[0][0].where.OR).toEqual([
      { codigo_estudiante: { contains: 'Rojas', mode: 'insensitive' } },
      { persona: { nombres: { contains: 'Rojas', mode: 'insensitive' } } },
      { persona: { apellido_paterno: { contains: 'Rojas', mode: 'insensitive' } } },
      { persona: { apellido_materno: { contains: 'Rojas', mode: 'insensitive' } } },
      { persona: { dni: { contains: 'Rojas', mode: 'insensitive' } } },
    ]);
  });

  it('un texto de búsqueda en blanco no filtra', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.listar({ buscar: '  ' });

    expect(prisma.estudiante.findMany.mock.calls[0][0].where.OR).toBeUndefined();
  });
});

describe('RepositorioEstudiantesPrisma.obtener', () => {
  it('devuelve el estudiante', async () => {
    expect((await crear().repositorio.obtener('est-1'))?.id).toBe('est-1');
  });

  it('devuelve null si no existe o está eliminado', async () => {
    expect(await crear([]).repositorio.obtener('x')).toBeNull();
    expect(await crear([registro('est-2', new Date())]).repositorio.obtener('est-2')).toBeNull();
  });
});

describe('RepositorioEstudiantesPrisma: comprobaciones', () => {
  it('dniEnUso consulta a las personas por ese DNI', async () => {
    const { repositorio, prisma } = crear();
    prisma.persona.findFirst.mockResolvedValue({ id: 'p9' });

    expect(await repositorio.dniEnUso('12345678')).toBe(true);
    expect(prisma.persona.findFirst).toHaveBeenCalledWith({ where: { dni: '12345678' } });
  });

  it('codigoEnUso consulta a los estudiantes por ese código', async () => {
    const { repositorio, prisma } = crear();

    expect(await repositorio.codigoEnUso('EST-9')).toBe(false);
    expect(prisma.estudiante.findFirst).toHaveBeenCalledWith({
      where: { codigo_estudiante: 'EST-9' },
    });
  });

  it('apoderadoExiste mira si hay un apoderado con ese id', async () => {
    const { repositorio, prisma } = crear();

    expect(await repositorio.apoderadoExiste('a1')).toBe(false);
    prisma.apoderado.findUnique.mockResolvedValue({ id: 'a1' });
    expect(await repositorio.apoderadoExiste('a1')).toBe(true);
  });
});

describe('RepositorioEstudiantesPrisma.guardarCambios', () => {
  it('escribe los datos de la persona y el código dentro de una transacción', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.guardarCambios('est-1', 'persona-1', { nombres: 'Lu' }, 'EST-NUEVO');

    expect(prisma.persona.update).toHaveBeenCalledWith({
      where: { id: 'persona-1' },
      data: { nombres: 'Lu' },
    });
    expect(prisma.estudiante.update).toHaveBeenCalledWith({
      where: { id: 'est-1' },
      data: { codigo_estudiante: 'EST-NUEVO' },
    });
    expect(prisma.estudiante_apoderado.upsert).not.toHaveBeenCalled();
  });

  it('sin código no actualiza el estudiante', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.guardarCambios('est-1', 'persona-1', {});

    expect(prisma.estudiante.update).not.toHaveBeenCalled();
  });

  it('vincula al apoderado: crea con tutor legal y principal por defecto', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.guardarCambios('est-1', 'persona-1', {}, undefined, { apoderadoId: 'a1' });

    expect(prisma.estudiante_apoderado.upsert).toHaveBeenCalledWith({
      where: { estudiante_id_apoderado_id: { estudiante_id: 'est-1', apoderado_id: 'a1' } },
      create: {
        estudiante_id: 'est-1',
        apoderado_id: 'a1',
        parentesco: 'TUTOR_LEGAL',
        es_principal: true,
      },
      update: { parentesco: undefined, es_principal: undefined },
    });
  });
});
