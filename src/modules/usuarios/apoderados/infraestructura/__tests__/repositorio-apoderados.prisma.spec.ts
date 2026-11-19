/**
 * @description Pruebas del repositorio de apoderados: las consultas que se hacen a Prisma y la escritura de cambios.
 */
import { describe, expect, it, vi } from 'vitest';
import { RepositorioApoderadosPrisma } from '../repositorio-apoderados.prisma.js';

function registro(id = 'apo-1', eliminado: Date | null = null) {
  return {
    id,
    fecha_creacion: new Date('2026-01-01'),
    fecha_modificacion: new Date('2026-01-01'),
    fecha_eliminacion: eliminado,
    persona: {
      id: 'persona-1',
      nombres: 'Roberto',
      apellido_paterno: 'Ramos',
      apellido_materno: null,
      dni: '11223344',
      cuenta_usuario: { estado: 'ACTIVA' },
    },
    estudiante_apoderado: [],
  };
}

function crear(registros: object[] = [registro()]) {
  const prisma = {
    apoderado: {
      findMany: vi.fn().mockResolvedValue(registros),
      findUnique: vi.fn().mockResolvedValue(registros[0] ?? null),
    },
    persona: { findFirst: vi.fn().mockResolvedValue(null) },
    estudiante: { findUnique: vi.fn().mockResolvedValue(null) },
    estudiante_apoderado: { upsert: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((operacion: (tx: unknown) => Promise<void>) =>
    operacion(prisma),
  );
  return { repositorio: new RepositorioApoderadosPrisma(prisma as never), prisma };
}

describe('RepositorioApoderadosPrisma.listar', () => {
  it('por defecto lista los no eliminados, ordenados por apellidos y nombres', async () => {
    const { repositorio, prisma } = crear();

    const lista = await repositorio.listar();

    expect(lista).toHaveLength(1);
    const consulta = prisma.apoderado.findMany.mock.calls[0][0];
    expect(consulta.where).toEqual({ fecha_eliminacion: null });
    expect(consulta.orderBy).toEqual([
      { persona: { apellido_paterno: 'asc' } },
      { persona: { apellido_materno: 'asc' } },
      { persona: { nombres: 'asc' } },
    ]);
  });

  it('de la cuenta pide solo el estado, nunca la fila completa (contraseña incluida)', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.listar();

    const incluir = prisma.apoderado.findMany.mock.calls[0][0].include;
    expect(incluir.persona.include.cuenta_usuario).toEqual({ select: { estado: true } });
  });

  it('activo=false lista los eliminados', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.listar({ activo: false });

    expect(prisma.apoderado.findMany.mock.calls[0][0].where).toEqual({
      fecha_eliminacion: { not: null },
    });
  });

  it('busca por nombres, apellidos o DNI sin distinguir mayúsculas', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.listar({ buscar: '  Ramos ' });

    expect(prisma.apoderado.findMany.mock.calls[0][0].where.persona).toEqual({
      OR: [
        { nombres: { contains: 'Ramos', mode: 'insensitive' } },
        { apellido_paterno: { contains: 'Ramos', mode: 'insensitive' } },
        { apellido_materno: { contains: 'Ramos', mode: 'insensitive' } },
        { dni: { contains: 'Ramos', mode: 'insensitive' } },
      ],
    });
  });

  it('un texto de búsqueda en blanco no filtra', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.listar({ buscar: '   ' });

    expect(prisma.apoderado.findMany.mock.calls[0][0].where.persona).toBeUndefined();
  });
});

describe('RepositorioApoderadosPrisma.obtener', () => {
  it('devuelve el apoderado con el estado de su cuenta', async () => {
    const { repositorio } = crear();

    const apoderado = await repositorio.obtener('apo-1');

    expect(apoderado?.id).toBe('apo-1');
    expect(apoderado?.estado).toBe('ACTIVO');
  });

  it('devuelve null si no existe o está eliminado', async () => {
    expect(await crear([]).repositorio.obtener('x')).toBeNull();
    expect(await crear([registro('apo-2', new Date())]).repositorio.obtener('apo-2')).toBeNull();
  });
});

describe('RepositorioApoderadosPrisma: comprobaciones', () => {
  it('dniEnUso consulta a las personas por ese DNI', async () => {
    const { repositorio, prisma } = crear();
    prisma.persona.findFirst.mockResolvedValue({ id: 'p9' });

    expect(await repositorio.dniEnUso('11223344')).toBe(true);
    expect(prisma.persona.findFirst).toHaveBeenCalledWith({ where: { dni: '11223344' } });
  });

  it('estudianteVigenteExiste es falso para uno que no existe o está eliminado', async () => {
    const { repositorio, prisma } = crear();

    expect(await repositorio.estudianteVigenteExiste('e1')).toBe(false);
    prisma.estudiante.findUnique.mockResolvedValue({ id: 'e1', fecha_eliminacion: new Date() });
    expect(await repositorio.estudianteVigenteExiste('e1')).toBe(false);
    prisma.estudiante.findUnique.mockResolvedValue({ id: 'e1', fecha_eliminacion: null });
    expect(await repositorio.estudianteVigenteExiste('e1')).toBe(true);
  });
});

describe('RepositorioApoderadosPrisma.guardarCambios', () => {
  it('escribe los datos de la persona dentro de una transacción', async () => {
    const { repositorio, prisma } = crear();
    const persona = { update: vi.fn().mockResolvedValue({}), findFirst: vi.fn() };
    prisma.$transaction.mockImplementation((operacion: (tx: unknown) => Promise<void>) =>
      operacion({ ...prisma, persona }),
    );

    await repositorio.guardarCambios('apo-1', 'persona-1', { nombres: 'Rob' });

    expect(persona.update).toHaveBeenCalledWith({
      where: { id: 'persona-1' },
      data: { nombres: 'Rob' },
    });
    expect(prisma.estudiante_apoderado.upsert).not.toHaveBeenCalled();
  });

  it('vincula al estudiante: crea con tutor legal y principal por defecto', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.guardarCambios('apo-1', 'persona-1', {}, { estudianteId: 'e1' });

    expect(prisma.estudiante_apoderado.upsert).toHaveBeenCalledWith({
      where: { estudiante_id_apoderado_id: { estudiante_id: 'e1', apoderado_id: 'apo-1' } },
      create: {
        estudiante_id: 'e1',
        apoderado_id: 'apo-1',
        parentesco: 'TUTOR_LEGAL',
        es_principal: true,
      },
      update: { parentesco: undefined, es_principal: undefined },
    });
  });

  it('respeta el parentesco y el principal enviados', async () => {
    const { repositorio, prisma } = crear();

    await repositorio.guardarCambios(
      'apo-1',
      'persona-1',
      {},
      { estudianteId: 'e1', parentesco: 'MADRE', esPrincipal: false },
    );

    const llamada = prisma.estudiante_apoderado.upsert.mock.calls[0][0];
    expect(llamada.create).toMatchObject({ parentesco: 'MADRE', es_principal: false });
    expect(llamada.update).toEqual({ parentesco: 'MADRE', es_principal: false });
  });
});
