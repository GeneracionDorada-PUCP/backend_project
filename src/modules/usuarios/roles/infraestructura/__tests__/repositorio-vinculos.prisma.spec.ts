/**
 * @description Pruebas del adaptador Prisma de vínculos: búsquedas de apoderados y estudiantes vigentes,
 * comprobaciones previas y las dos escrituras atómicas.
 */
import { describe, expect, it, vi } from 'vitest';
import { RepositorioVinculosPrisma } from '../repositorio-vinculos.prisma.js';

function crear() {
  const prisma = {
    apoderado: { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn() },
    estudiante: { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn() },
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
      update: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([]),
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

describe('RepositorioVinculosPrisma · vínculos guardados', () => {
  const persona = (nombres: string, paterno: string, materno: string | null, dni: string) => ({
    id: `per-${dni}`,
    nombres,
    apellido_paterno: paterno,
    apellido_materno: materno,
    dni,
  });

  it('V1: obtenerApoderadosDeEstudiante lista sus apoderados con parentesco, principal y a cuántos estudiantes tiene cada uno', async () => {
    const { prisma, repositorio } = crear();
    prisma.estudiante.findFirst.mockResolvedValue({
      estudiante_apoderado: [
        {
          parentesco: 'PADRE',
          es_principal: false,
          apoderado: {
            id: 'apo-2',
            persona: persona('Luis', 'Torres', null, '40111222'),
            _count: { estudiante_apoderado: 1 },
          },
        },
        {
          parentesco: 'MADRE',
          es_principal: true,
          apoderado: {
            id: 'apo-1',
            persona: persona('Marta', 'Quispe', 'Rojas', '40123456'),
            _count: { estudiante_apoderado: 2 },
          },
        },
      ],
    });

    const lista = await repositorio.obtenerApoderadosDeEstudiante('est-1');

    expect(prisma.estudiante.findFirst.mock.calls[0]![0].where).toEqual({
      id: 'est-1',
      fecha_eliminacion: null,
    });
    expect(lista).toEqual([
      {
        apoderadoId: 'apo-1',
        personaId: 'per-40123456',
        nombreCompleto: 'Marta Quispe Rojas',
        dni: '40123456',
        parentesco: 'MADRE',
        esPrincipal: true,
        cantidadEstudiantes: 2,
      },
      {
        apoderadoId: 'apo-2',
        personaId: 'per-40111222',
        nombreCompleto: 'Luis Torres',
        dni: '40111222',
        parentesco: 'PADRE',
        esPrincipal: false,
        cantidadEstudiantes: 1,
      },
    ]);
  });

  it('V1: obtenerApoderadosDeEstudiante devuelve null si el estudiante no existe o está dado de baja', async () => {
    const { prisma, repositorio } = crear();
    prisma.estudiante.findFirst.mockResolvedValue(null);

    expect(await repositorio.obtenerApoderadosDeEstudiante('est-x')).toBeNull();
  });

  it('V2: obtenerEstudiantesDeApoderado lista sus estudiantes con grado, otros apoderados y quién es el principal', async () => {
    const { prisma, repositorio } = crear();
    prisma.apoderado.findFirst.mockResolvedValue({
      estudiante_apoderado: [
        {
          parentesco: 'MADRE',
          es_principal: false,
          estudiante: {
            id: 'est-1',
            persona: persona('Luis', 'Pérez', 'Quispe', '71234567'),
            matricula: [{ seccion_grado_anio: { grado: { nombre: '2.º de secundaria' } } }],
            estudiante_apoderado: [
              {
                apoderado_id: 'apo-yo',
                es_principal: false,
                apoderado: { persona: { nombres: 'Marta', apellido_paterno: 'Quispe' } },
              },
              {
                apoderado_id: 'apo-otro',
                es_principal: true,
                apoderado: { persona: { nombres: 'Roberto', apellido_paterno: 'Castillo' } },
              },
            ],
          },
        },
      ],
    });

    const lista = await repositorio.obtenerEstudiantesDeApoderado('apo-yo');

    expect(lista).toEqual([
      {
        estudianteId: 'est-1',
        nombreCompleto: 'Luis Pérez Quispe',
        dni: '71234567',
        gradoActual: '2.º de secundaria',
        parentesco: 'MADRE',
        esPrincipal: false,
        otrosApoderados: 1,
        apoderadoPrincipal: 'Roberto Castillo',
      },
    ]);
  });

  it('V2: obtenerEstudiantesDeApoderado devuelve null si el apoderado no existe o está dado de baja', async () => {
    const { prisma, repositorio } = crear();
    prisma.apoderado.findFirst.mockResolvedValue(null);

    expect(await repositorio.obtenerEstudiantesDeApoderado('apo-x')).toBeNull();
  });
});

describe('RepositorioVinculosPrisma · reemplazarApoderadosDeEstudiante', () => {
  function conTransaccion(actuales: string[]) {
    const { prisma, repositorio } = crear();
    const tx = transaccion();
    tx.estudiante_apoderado.findMany.mockResolvedValue(
      actuales.map((id) => ({ apoderado_id: id })),
    );
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) => cb(tx));
    return { prisma, repositorio, tx };
  }

  it('V1: quita los que ya no están, actualiza parentesco y principal de los que siguen y enlaza los nuevos, en una transacción', async () => {
    const { prisma, repositorio, tx } = conTransaccion(['apo-a', 'apo-b']);

    const nuevos = await repositorio.reemplazarApoderadosDeEstudiante('est-1', [
      { apoderadoId: 'apo-a', parentesco: 'TUTOR_LEGAL', esPrincipal: true },
      { apoderadoId: 'apo-c', parentesco: 'PADRE', esPrincipal: false },
    ]);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.estudiante_apoderado.deleteMany).toHaveBeenCalledWith({
      where: { estudiante_id: 'est-1', apoderado_id: { in: ['apo-b'] } },
    });
    expect(tx.estudiante_apoderado.update).toHaveBeenCalledWith({
      where: { estudiante_id_apoderado_id: { estudiante_id: 'est-1', apoderado_id: 'apo-a' } },
      data: { parentesco: 'TUTOR_LEGAL', es_principal: true },
    });
    expect(tx.estudiante_apoderado.create).toHaveBeenCalledWith({
      data: {
        estudiante_id: 'est-1',
        apoderado_id: 'apo-c',
        parentesco: 'PADRE',
        es_principal: false,
      },
    });
    expect(nuevos).toEqual([]);
  });

  it('V1: un apoderado nuevo crea su persona (con el correo de acceso) y su perfil, y queda vinculado', async () => {
    const { repositorio, tx } = conTransaccion(['apo-a']);

    const nuevos = await repositorio.reemplazarApoderadosDeEstudiante('est-1', [
      { apoderadoId: 'apo-a', parentesco: 'MADRE', esPrincipal: true },
      {
        nuevo: {
          nombres: 'Luis',
          apellidoPaterno: 'Torres',
          dni: '40111222',
          fechaNacimiento: new Date('1980-01-01'),
          correoAcceso: 'luis@familia.pe',
        },
        parentesco: 'PADRE',
        esPrincipal: false,
      },
    ]);

    expect(tx.persona.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ dni: '40111222', correo: 'luis@familia.pe' }),
    });
    expect(tx.apoderado.create).toHaveBeenCalledWith({ data: { persona_id: 'per-1' } });
    expect(nuevos).toEqual([
      {
        apoderadoId: 'apo-2',
        personaId: 'per-1',
        correoAcceso: 'luis@familia.pe',
        nombres: 'Luis',
      },
    ]);
  });
});

describe('RepositorioVinculosPrisma · reemplazarEstudiantesDeApoderado', () => {
  function conTransaccion(actuales: { estudiante_id: string; es_principal: boolean }[]) {
    const { prisma, repositorio } = crear();
    const tx = transaccion();
    tx.estudiante_apoderado.findMany.mockResolvedValue(actuales);
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) => cb(tx));
    return { prisma, repositorio, tx };
  }

  it('V2: quita los que ya no están y cambia el parentesco de los que se conservan sin tocar su principal', async () => {
    const { repositorio, tx } = conTransaccion([
      { estudiante_id: 'e1', es_principal: true },
      { estudiante_id: 'e2', es_principal: false },
    ]);

    const resultado = await repositorio.reemplazarEstudiantesDeApoderado('apo-yo', [
      { estudianteId: 'e1', parentesco: 'TUTOR_LEGAL', esPrincipal: true },
    ]);

    expect(tx.estudiante_apoderado.deleteMany).toHaveBeenCalledWith({
      where: { apoderado_id: 'apo-yo', estudiante_id: { in: ['e2'] } },
    });
    expect(tx.estudiante_apoderado.update).toHaveBeenCalledWith({
      where: { estudiante_id_apoderado_id: { estudiante_id: 'e1', apoderado_id: 'apo-yo' } },
      data: { parentesco: 'TUTOR_LEGAL' },
    });
    expect(tx.estudiante_apoderado.updateMany).not.toHaveBeenCalled();
    expect(resultado).toEqual({
      estudiantesCreados: 0,
      estudiantesVinculados: 0,
      estudiantesQuitados: 1,
    });
  });

  it('V4: pasar a ser el principal de un estudiante que se conserva baja antes al principal anterior', async () => {
    const { repositorio, tx } = conTransaccion([{ estudiante_id: 'e1', es_principal: false }]);

    await repositorio.reemplazarEstudiantesDeApoderado('apo-yo', [
      { estudianteId: 'e1', parentesco: 'PADRE', esPrincipal: true },
    ]);

    expect(tx.estudiante_apoderado.updateMany).toHaveBeenCalledWith({
      where: { estudiante_id: 'e1', es_principal: true },
      data: { es_principal: false },
    });
    expect(tx.estudiante_apoderado.update).toHaveBeenCalledWith({
      where: { estudiante_id_apoderado_id: { estudiante_id: 'e1', apoderado_id: 'apo-yo' } },
      data: { parentesco: 'PADRE', es_principal: true },
    });
  });

  it('V2: un estudiante nuevo se crea sin cuenta con este apoderado como principal y uno existente se enlaza', async () => {
    const { repositorio, tx } = conTransaccion([{ estudiante_id: 'e1', es_principal: true }]);

    const resultado = await repositorio.reemplazarEstudiantesDeApoderado('apo-yo', [
      { estudianteId: 'e1', parentesco: 'MADRE', esPrincipal: true },
      {
        nuevo: {
          nombres: 'Ana',
          apellidoPaterno: 'Pérez',
          dni: '71234568',
          fechaNacimiento: new Date('2012-03-01'),
          genero: 'Femenino',
        },
        parentesco: 'MADRE',
        esPrincipal: false,
      },
      { estudianteId: 'e9', parentesco: 'OTRO', esPrincipal: false },
    ]);

    expect(tx.estudiante.create).toHaveBeenCalledWith({
      data: { persona_id: 'per-1', codigo_estudiante: 'EST-71234568' },
    });
    expect(tx.estudiante_apoderado.create).toHaveBeenCalledWith({
      data: {
        estudiante_id: 'est-2',
        apoderado_id: 'apo-yo',
        parentesco: 'MADRE',
        es_principal: true,
      },
    });
    expect(tx.estudiante_apoderado.create).toHaveBeenCalledWith({
      data: {
        estudiante_id: 'e9',
        apoderado_id: 'apo-yo',
        parentesco: 'OTRO',
        es_principal: false,
      },
    });
    expect(resultado).toEqual({
      estudiantesCreados: 1,
      estudiantesVinculados: 1,
      estudiantesQuitados: 0,
    });
  });
});
