/**
 * @description Pruebas del adaptador Prisma de vínculos: búsquedas de apoderados y estudiantes vigentes,
 * comprobaciones previas y las dos escrituras atómicas.
 */
import { describe, expect, it, vi } from 'vitest';
import { RepositorioVinculosPrisma } from '../repositorio-vinculos.prisma.js';

function crear() {
  const prisma = {
    apoderado: { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn() },
    estudiante: { findMany: vi.fn(), count: vi.fn() },
    persona: { findMany: vi.fn() },
    cuenta_usuario: { findMany: vi.fn() },
    $transaction: vi.fn(),
  };
  return { prisma, repositorio: new RepositorioVinculosPrisma(prisma as never) };
}

/** Cliente de transacción en memoria: cada create devuelve un id numerado y deja constancia de lo escrito. */
function transaccion() {
  let n = 0;
  const siguiente = (prefijo: string) => ({ id: `${prefijo}-${++n}` });
  return {
    persona: { create: vi.fn().mockImplementation(() => Promise.resolve(siguiente('per'))) },
    estudiante: { create: vi.fn().mockImplementation(() => Promise.resolve(siguiente('est'))) },
    apoderado: {
      create: vi.fn().mockImplementation(() => Promise.resolve(siguiente('apo'))),
      findFirst: vi.fn().mockResolvedValue({ id: 'apo-propio' }),
    },
    estudiante_apoderado: {
      create: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

describe('RepositorioVinculosPrisma · búsquedas', () => {
  it('CA-32: busca apoderados vigentes, cada palabra del criterio en algún dato de la persona', async () => {
    const { prisma, repositorio } = crear();
    prisma.apoderado.findMany.mockResolvedValue([
      {
        id: 'apo-1',
        persona: {
          nombres: 'Marta',
          apellido_paterno: 'Quispe',
          apellido_materno: 'Rojas',
          dni: '40123456',
        },
        _count: { estudiante_apoderado: 2 },
      },
    ]);

    const resultado = await repositorio.buscarApoderados('marta quispe');

    const donde = prisma.apoderado.findMany.mock.calls[0]![0].where;
    expect(donde.fecha_eliminacion).toBeNull();
    expect(donde.persona.fecha_eliminacion).toBeNull();
    expect(donde.persona.AND).toHaveLength(2);
    expect(donde.persona.AND[0].OR).toEqual(
      expect.arrayContaining([{ dni: { contains: 'marta' } }]),
    );
    expect(prisma.apoderado.findMany.mock.calls[0]![0].take).toBe(8);
    expect(resultado).toEqual([
      {
        apoderadoId: 'apo-1',
        nombreCompleto: 'Marta Quispe Rojas',
        dni: '40123456',
        cantidadEstudiantes: 2,
      },
    ]);
  });

  it('CA-32: busca estudiantes vigentes con su grado actual y su apoderado principal', async () => {
    const { prisma, repositorio } = crear();
    prisma.estudiante.findMany.mockResolvedValue([
      {
        id: 'est-1',
        persona: {
          nombres: 'Luis',
          apellido_paterno: 'Pérez',
          apellido_materno: null,
          dni: '71234567',
        },
        matricula: [{ seccion_grado_anio: { grado: { nombre: '2.º de secundaria' } } }],
        estudiante_apoderado: [
          { apoderado: { persona: { nombres: 'Marta', apellido_paterno: 'Quispe' } } },
        ],
      },
      {
        id: 'est-2',
        persona: {
          nombres: 'Ana',
          apellido_paterno: 'Díaz',
          apellido_materno: 'Soto',
          dni: '71234568',
        },
        matricula: [],
        estudiante_apoderado: [],
      },
    ]);

    const resultado = await repositorio.buscarEstudiantes('7123');

    expect(prisma.estudiante.findMany.mock.calls[0]![0].where.fecha_eliminacion).toBeNull();
    expect(resultado).toEqual([
      {
        estudianteId: 'est-1',
        nombreCompleto: 'Luis Pérez',
        dni: '71234567',
        gradoActual: '2.º de secundaria',
        apoderadoPrincipal: 'Marta Quispe',
      },
      {
        estudianteId: 'est-2',
        nombreCompleto: 'Ana Díaz Soto',
        dni: '71234568',
        gradoActual: null,
        apoderadoPrincipal: null,
      },
    ]);
  });
});

describe('RepositorioVinculosPrisma · comprobaciones', () => {
  it('apoderadosVigentesExisten: compara lo contado con lo pedido, sin repetidos', async () => {
    const { prisma, repositorio } = crear();
    prisma.apoderado.count.mockResolvedValue(2);

    expect(await repositorio.apoderadosVigentesExisten(['a', 'b', 'a'])).toBe(true);
    expect(prisma.apoderado.count).toHaveBeenCalledWith({
      where: {
        id: { in: ['a', 'b'] },
        fecha_eliminacion: null,
        persona: { fecha_eliminacion: null },
      },
    });

    prisma.apoderado.count.mockResolvedValue(1);
    expect(await repositorio.apoderadosVigentesExisten(['a', 'b'])).toBe(false);
  });

  it('estudiantesVigentesExisten: compara lo contado con lo pedido', async () => {
    const { prisma, repositorio } = crear();
    prisma.estudiante.count.mockResolvedValue(1);

    expect(await repositorio.estudiantesVigentesExisten(['e1'])).toBe(true);
    prisma.estudiante.count.mockResolvedValue(0);
    expect(await repositorio.estudiantesVigentesExisten(['e1'])).toBe(false);
  });

  it('sin ids no consulta y da por cumplida la comprobación', async () => {
    const { prisma, repositorio } = crear();

    expect(await repositorio.apoderadosVigentesExisten([])).toBe(true);
    expect(await repositorio.estudiantesVigentesExisten([])).toBe(true);
    expect(prisma.apoderado.count).not.toHaveBeenCalled();
    expect(prisma.estudiante.count).not.toHaveBeenCalled();
  });

  it('dnisEnUso: devuelve los DNI de personas no eliminadas', async () => {
    const { prisma, repositorio } = crear();
    prisma.persona.findMany.mockResolvedValue([{ dni: '11111111' }]);

    expect(await repositorio.dnisEnUso(['11111111', '22222222'])).toEqual(['11111111']);
    expect(prisma.persona.findMany).toHaveBeenCalledWith({
      where: { dni: { in: ['11111111', '22222222'] }, fecha_eliminacion: null },
      select: { dni: true },
    });
  });

  it('CA-26: correosEnUso devuelve los correos de cualquier cuenta y los de personas vigentes', async () => {
    const { prisma, repositorio } = crear();
    prisma.cuenta_usuario.findMany.mockResolvedValue([{ correo_acceso: 'a@colegio.edu.pe' }]);
    prisma.persona.findMany.mockResolvedValue([{ correo: 'familia@correo.com' }, { correo: null }]);

    const enUso = await repositorio.correosEnUso(['a@colegio.edu.pe', 'familia@correo.com']);

    expect(enUso).toEqual(['a@colegio.edu.pe', 'familia@correo.com']);
    expect(prisma.cuenta_usuario.findMany).toHaveBeenCalledWith({
      where: { correo_acceso: { in: ['a@colegio.edu.pe', 'familia@correo.com'] } },
      select: { correo_acceso: true },
    });
    expect(prisma.persona.findMany).toHaveBeenCalledWith({
      where: {
        correo: { in: ['a@colegio.edu.pe', 'familia@correo.com'] },
        fecha_eliminacion: null,
      },
      select: { correo: true },
    });
  });
});

describe('RepositorioVinculosPrisma · crearEstudianteConApoderados', () => {
  const estudiante = {
    nombres: 'Luis',
    apellidoPaterno: 'Pérez',
    dni: '71234567',
    fechaNacimiento: new Date('2012-03-01'),
    genero: 'Masculino',
    correo: 'familia@correo.com',
  };

  it('CA-25: crea persona, estudiante EST-{dni} y el vínculo con el apoderado existente, todo en una transacción', async () => {
    const { prisma, repositorio } = crear();
    const tx = transaccion();
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) => cb(tx));

    const resultado = await repositorio.crearEstudianteConApoderados({
      estudiante,
      apoderados: [{ apoderadoId: 'apo-x', parentesco: 'MADRE', esPrincipal: true }],
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.persona.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        dni: '71234567',
        nombres: 'Luis',
        apellido_materno: null,
        genero: 'Masculino',
        correo: 'familia@correo.com',
      }),
    });
    expect(tx.estudiante.create).toHaveBeenCalledWith({
      data: { persona_id: 'per-1', codigo_estudiante: 'EST-71234567' },
    });
    expect(tx.estudiante_apoderado.create).toHaveBeenCalledWith({
      data: {
        estudiante_id: 'est-2',
        apoderado_id: 'apo-x',
        parentesco: 'MADRE',
        es_principal: true,
      },
    });
    expect(resultado).toEqual({ estudianteId: 'est-2', personaId: 'per-1', apoderadosNuevos: [] });
  });

  it('CA-26: un apoderado nuevo crea su persona (correo de acceso como correo) y su perfil, y se vincula', async () => {
    const { prisma, repositorio } = crear();
    const tx = transaccion();
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) => cb(tx));

    const resultado = await repositorio.crearEstudianteConApoderados({
      estudiante,
      apoderados: [
        {
          nuevo: {
            nombres: 'Luis',
            apellidoPaterno: 'Torres',
            dni: '40111222',
            fechaNacimiento: new Date('1980-01-01'),
            telefono: '987654321',
            correoAcceso: 'luis@familia.pe',
          },
          parentesco: 'PADRE',
          esPrincipal: true,
        },
      ],
    });

    expect(tx.persona.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        dni: '40111222',
        telefono: '987654321',
        correo: 'luis@familia.pe',
      }),
    });
    expect(tx.apoderado.create).toHaveBeenCalledWith({ data: { persona_id: 'per-3' } });
    expect(tx.estudiante_apoderado.create).toHaveBeenCalledWith({
      data: {
        estudiante_id: 'est-2',
        apoderado_id: 'apo-4',
        parentesco: 'PADRE',
        es_principal: true,
      },
    });
    expect(resultado.apoderadosNuevos).toEqual([
      {
        apoderadoId: 'apo-4',
        personaId: 'per-3',
        correoAcceso: 'luis@familia.pe',
        nombres: 'Luis',
      },
    ]);
  });
});

describe('RepositorioVinculosPrisma · vincularEstudiantes', () => {
  const nuevo = {
    nombres: 'Ana',
    apellidoPaterno: 'Pérez',
    dni: '71234568',
    fechaNacimiento: new Date('2012-03-01'),
    genero: 'Femenino',
  };

  function conTransaccion() {
    const { prisma, repositorio } = crear();
    const tx = transaccion();
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) => cb(tx));
    return { prisma, repositorio, tx };
  }

  it('CA-28: un estudiante nuevo se crea sin cuenta y queda con este apoderado como principal', async () => {
    const { repositorio, tx } = conTransaccion();

    const resultado = await repositorio.vincularEstudiantes('per-apo', [
      { nuevo, parentesco: 'MADRE', esPrincipal: false },
    ]);

    expect(tx.apoderado.findFirst).toHaveBeenCalledWith({
      where: { persona_id: 'per-apo', fecha_eliminacion: null },
      select: { id: true },
    });
    expect(tx.estudiante.create).toHaveBeenCalledWith({
      data: { persona_id: 'per-1', codigo_estudiante: 'EST-71234568' },
    });
    expect(tx.estudiante_apoderado.create).toHaveBeenCalledWith({
      data: {
        estudiante_id: 'est-2',
        apoderado_id: 'apo-propio',
        parentesco: 'MADRE',
        es_principal: true,
      },
    });
    expect(resultado).toEqual({ estudiantesCreados: 1, estudiantesVinculados: 0 });
  });

  it('CA-28: un estudiante existente se enlaza como no principal sin tocar al principal actual', async () => {
    const { repositorio, tx } = conTransaccion();

    const resultado = await repositorio.vincularEstudiantes('per-apo', [
      { estudianteId: 'est-9', parentesco: 'PADRE', esPrincipal: false },
    ]);

    expect(tx.estudiante_apoderado.updateMany).not.toHaveBeenCalled();
    expect(tx.estudiante_apoderado.create).toHaveBeenCalledWith({
      data: {
        estudiante_id: 'est-9',
        apoderado_id: 'apo-propio',
        parentesco: 'PADRE',
        es_principal: false,
      },
    });
    expect(resultado).toEqual({ estudiantesCreados: 0, estudiantesVinculados: 1 });
  });

  it('CA-28: marcarlo como principal baja antes al principal anterior, en la misma transacción', async () => {
    const { prisma, repositorio, tx } = conTransaccion();

    await repositorio.vincularEstudiantes('per-apo', [
      { estudianteId: 'est-9', parentesco: 'PADRE', esPrincipal: true },
    ]);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.estudiante_apoderado.updateMany).toHaveBeenCalledWith({
      where: { estudiante_id: 'est-9', es_principal: true },
      data: { es_principal: false },
    });
    const orden = [
      tx.estudiante_apoderado.updateMany.mock.invocationCallOrder[0]!,
      tx.estudiante_apoderado.create.mock.invocationCallOrder[0]!,
    ];
    expect(orden[0]).toBeLessThan(orden[1]!);
  });

  it('CA-28: si la persona ya no tiene perfil de apoderado vigente responde 422 y no escribe', async () => {
    const { repositorio, tx } = conTransaccion();
    tx.apoderado.findFirst.mockResolvedValue(null);

    await expect(
      repositorio.vincularEstudiantes('per-apo', [
        { estudianteId: 'est-9', parentesco: 'PADRE', esPrincipal: false },
      ]),
    ).rejects.toThrow('La persona no tiene un perfil de apoderado vigente');
    expect(tx.estudiante_apoderado.create).not.toHaveBeenCalled();
  });
});
