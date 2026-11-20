import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { SeccionGradoAnioEntity } from '../dominio/seccion-grado-anio.entity.js';
import { SeccionesGradoAnioService } from './secciones-grado-anio.service.js';

/** Pruebas del aula base de una sección (`espacio_id`): qué se valida y qué se guarda. */

const SECCION_ID = '11111111-1111-4111-8111-111111111111';
const ANIO_ID = '22222222-2222-4222-8222-222222222222';
const ESPACIO_ID = '66666666-6666-4666-8666-666666666666';
const OTRA_SECCION_ID = '77777777-7777-4777-8777-777777777777';

interface Opciones {
  /** Aula base que la sección tiene antes de la operación. */
  espacioActual?: string | null;
  /** El espacio que se consulta: `null` si no existe. */
  espacio?: { id: string; nombre: string; capacidad: number; activo: boolean } | null;
  /** Otra sección del mismo año que ya usa el espacio como aula base. */
  ocupadoPor?: { id: string; nombre: string } | null;
  aforoActual?: number;
  /** Horas (día y franja) de clases de esta sección que usan su aula base por no tener espacio propio. */
  horasHeredadas?: Array<{ dia_semana: string; franja_horaria_id: string }>;
  /** Clase de otra sección que ya reserva el espacio nuevo en alguna de esas horas. */
  claseEnChoque?: { dia_semana: string; seccion: string } | null;
  /** La sección tiene un horario aprobado. */
  horarioAprobado?: boolean;
  /** Espacio propio de alguna clase de la sección cuya capacidad no alcanzaría para el aforo nuevo. */
  espacioPropioChico?: { nombre: string; capacidad: number } | null;
}

function registro(espacioId: string | null, aforo: number) {
  return {
    id: SECCION_ID,
    nombre: 'A',
    aforo,
    grado_id: 'g1',
    anio_escolar_id: ANIO_ID,
    tutor_docente_id: null,
    espacio_id: espacioId,
    grado: null,
    anio_escolar: null,
    docente: null,
    espacio: null,
  };
}

function crearServicio(opciones: Opciones = {}) {
  const {
    espacioActual = null,
    espacio = { id: ESPACIO_ID, nombre: 'Aula 1.° A', capacidad: 35, activo: true },
    ocupadoPor = null,
    aforoActual = 30,
    horasHeredadas = [],
    claseEnChoque = null,
    horarioAprobado = false,
    espacioPropioChico = null,
  } = opciones;
  const guardar = ({ data }: { data: { espacio_id?: string | null; aforo?: number } }) =>
    Promise.resolve(registro(data.espacio_id ?? null, data.aforo ?? aforoActual));
  const tx = {
    seccion_grado_anio: {
      create: vi.fn().mockImplementation(guardar),
      update: vi.fn().mockImplementation(guardar),
    },
    cuenta_usuario: { findFirst: vi.fn().mockResolvedValue(null) },
    rol: { findFirst: vi.fn().mockResolvedValue(null) },
    cuenta_rol: { upsert: vi.fn(), deleteMany: vi.fn() },
  };
  const prisma = {
    grado: { findFirst: vi.fn().mockResolvedValue({ id: 'g1', vigente: true }) },
    anio_escolar: { findUnique: vi.fn().mockResolvedValue({ id: ANIO_ID }) },
    espacio: { findUnique: vi.fn().mockResolvedValue(espacio) },
    seccion_grado_anio: {
      findUnique: vi.fn().mockResolvedValue(registro(espacioActual, aforoActual)),
      findFirst: vi
        .fn()
        .mockImplementation(({ where }: { where: { espacio_id?: string } }) =>
          Promise.resolve(where.espacio_id !== undefined ? ocupadoPor : null),
        ),
    },
    docente: { findUnique: vi.fn() },
    horario: { findFirst: vi.fn().mockResolvedValue(horarioAprobado ? { id: 'h1' } : null) },
    bloque_horario: {
      findMany: vi.fn().mockResolvedValue(horasHeredadas),
      findFirst: vi.fn().mockImplementation(({ where }: { where: { espacio?: unknown } }) =>
        Promise.resolve(
          where.espacio !== undefined
            ? espacioPropioChico && { espacio: espacioPropioChico }
            : claseEnChoque
              ? {
                  dia_semana: claseEnChoque.dia_semana,
                  asignacion_curso: {
                    horario: {
                      seccion_grado_anio: {
                        nombre: claseEnChoque.seccion,
                        grado: { nombre: '2.° Secundaria' },
                      },
                    },
                  },
                }
              : null,
        ),
      ),
    },
    $transaction: vi
      .fn()
      .mockImplementation((operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
  };
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const servicio = new SeccionesGradoAnioService(
    prisma as unknown as PrismaService,
    logger as unknown as LoggerService,
  );
  return { servicio, prisma, tx };
}

const ALTA = { nombre: 'A', aforo: 30, gradoId: 'g1', anioEscolarId: ANIO_ID };

describe('SeccionesGradoAnioService: aula base al crear', () => {
  it('sin aula base no consulta espacios ni guarda espacio_id', async () => {
    const { servicio, prisma, tx } = crearServicio();

    await servicio.create(ALTA);

    expect(prisma.espacio.findUnique).not.toHaveBeenCalled();
    expect(tx.seccion_grado_anio.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ espacio_id: null }) }),
    );
  });

  it('con aula base válida la guarda', async () => {
    const { servicio, tx } = crearServicio();

    await servicio.create({ ...ALTA, espacioId: ESPACIO_ID });

    expect(tx.seccion_grado_anio.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ espacio_id: ESPACIO_ID }) }),
    );
  });

  it('un espacio que no existe se rechaza con 404', async () => {
    const { servicio } = crearServicio({ espacio: null });

    await expect(servicio.create({ ...ALTA, espacioId: ESPACIO_ID })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('un espacio inactivo se rechaza', async () => {
    const { servicio } = crearServicio({
      espacio: { id: ESPACIO_ID, nombre: 'Aula', capacidad: 35, activo: false },
    });

    await expect(servicio.create({ ...ALTA, espacioId: ESPACIO_ID })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('un aforo mayor que la capacidad del espacio se rechaza y dice ambos números', async () => {
    const { servicio } = crearServicio({
      espacio: { id: ESPACIO_ID, nombre: 'Aula 1.° A', capacidad: 25, activo: true },
    });

    const falla = servicio.create({ ...ALTA, aforo: 30, espacioId: ESPACIO_ID });

    await expect(falla).rejects.toBeInstanceOf(ConflictException);
    await expect(falla).rejects.toThrow(/30.*25|25.*30/);
  });

  it('un aforo igual a la capacidad es válido', async () => {
    const { servicio } = crearServicio({
      espacio: { id: ESPACIO_ID, nombre: 'Aula', capacidad: 30, activo: true },
    });

    await expect(servicio.create({ ...ALTA, espacioId: ESPACIO_ID })).resolves.toBeDefined();
  });

  it('un espacio que ya es aula base de otra sección del mismo año se rechaza', async () => {
    const { servicio } = crearServicio({ ocupadoPor: { id: OTRA_SECCION_ID, nombre: 'B' } });

    await expect(servicio.create({ ...ALTA, espacioId: ESPACIO_ID })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

describe('SeccionesGradoAnioService: aula base al actualizar', () => {
  it('sin mencionar el aula base ni el aforo no consulta espacios ni los cambia', async () => {
    const { servicio, prisma, tx } = crearServicio({ espacioActual: ESPACIO_ID });

    await servicio.update(SECCION_ID, { nombre: 'A1' });

    expect(prisma.espacio.findUnique).not.toHaveBeenCalled();
    const { data } = tx.seccion_grado_anio.update.mock.calls[0]![0] as { data: object };
    expect(data).not.toHaveProperty('espacio');
  });

  it('asignar un aula base valida el espacio, excluye a la propia sección y la conecta', async () => {
    const { servicio, prisma, tx } = crearServicio();

    await servicio.update(SECCION_ID, { espacioId: ESPACIO_ID });

    expect(prisma.seccion_grado_anio.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ espacio_id: ESPACIO_ID, NOT: { id: SECCION_ID } }),
      }),
    );
    const { data } = tx.seccion_grado_anio.update.mock.calls[0]![0] as { data: object };
    expect(data).toMatchObject({ espacio: { connect: { id: ESPACIO_ID } } });
  });

  it('quitar el aula base con null la desconecta sin consultar espacios', async () => {
    const { servicio, prisma, tx } = crearServicio({ espacioActual: ESPACIO_ID });

    await servicio.update(SECCION_ID, { espacioId: null });

    expect(prisma.espacio.findUnique).not.toHaveBeenCalled();
    const { data } = tx.seccion_grado_anio.update.mock.calls[0]![0] as { data: object };
    expect(data).toMatchObject({ espacio: { disconnect: true } });
  });

  it('subir el aforo por encima de la capacidad del aula base actual se rechaza', async () => {
    const { servicio } = crearServicio({
      espacioActual: ESPACIO_ID,
      espacio: { id: ESPACIO_ID, nombre: 'Aula 1.° A', capacidad: 30, activo: true },
    });

    await expect(servicio.update(SECCION_ID, { aforo: 40 })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('subir el aforo no se bloquea si el aula base actual quedó inactiva pero alcanza', async () => {
    const { servicio } = crearServicio({
      espacioActual: ESPACIO_ID,
      espacio: { id: ESPACIO_ID, nombre: 'Aula', capacidad: 50, activo: false },
    });

    await expect(servicio.update(SECCION_ID, { aforo: 40 })).resolves.toBeDefined();
  });

  it('subir el aforo de una sección sin aula base no consulta espacios', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.update(SECCION_ID, { aforo: 40 });

    expect(prisma.espacio.findUnique).not.toHaveBeenCalled();
  });

  it('cambiar de aula base con un aforo mayor se valida contra la capacidad de la nueva', async () => {
    const { servicio } = crearServicio({
      espacioActual: null,
      espacio: { id: ESPACIO_ID, nombre: 'Aula chica', capacidad: 20, activo: true },
    });

    await expect(
      servicio.update(SECCION_ID, { espacioId: ESPACIO_ID, aforo: 25 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('SeccionesGradoAnioService: aula base y horario', () => {
  const HORA = { dia_semana: 'LUNES', franja_horaria_id: 'f1' };

  it('rechaza quitar el aula base si la sección tiene un horario aprobado', async () => {
    const { servicio, tx } = crearServicio({ espacioActual: ESPACIO_ID, horarioAprobado: true });

    const error = await servicio.update(SECCION_ID, { espacioId: null }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as Error).message).toMatch(/horario aprobado/);
    expect(tx.seccion_grado_anio.update).not.toHaveBeenCalled();
  });

  it('solo cuenta el horario aprobado si alguna de sus clases quedaría sin aula', async () => {
    const { servicio, prisma } = crearServicio({ espacioActual: ESPACIO_ID });

    await servicio.update(SECCION_ID, { espacioId: null });

    expect(prisma.horario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          seccion_grado_anio_id: SECCION_ID,
          estado: 'PUBLICADO',
          asignacion_curso: { some: { bloque_horario: { some: { espacio_id: null } } } },
        }) as unknown,
      }),
    );
  });

  it('permite quitar el aula base si el horario no está aprobado', async () => {
    const { servicio, tx } = crearServicio({ espacioActual: ESPACIO_ID });

    await servicio.update(SECCION_ID, { espacioId: null });

    expect(tx.seccion_grado_anio.update).toHaveBeenCalled();
  });

  it('rechaza el aula nueva si otra sección ya la reserva a la misma hora que una clase heredada', async () => {
    const { servicio, tx } = crearServicio({
      horasHeredadas: [HORA],
      claseEnChoque: { dia_semana: 'LUNES', seccion: 'B' },
    });

    const error = await servicio
      .update(SECCION_ID, { espacioId: ESPACIO_ID })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as Error).message).toMatch(/2\.° Secundaria B/);
    expect(tx.seccion_grado_anio.update).not.toHaveBeenCalled();
  });

  it('asigna el aula aunque el horario esté aprobado cuando no hay choques', async () => {
    const { servicio, tx } = crearServicio({ horasHeredadas: [HORA], horarioAprobado: true });

    await servicio.update(SECCION_ID, { espacioId: ESPACIO_ID });

    expect(tx.seccion_grado_anio.update).toHaveBeenCalled();
  });

  it('subir el aforo se rechaza si una clase usa un espacio propio que no alcanzaría', async () => {
    const { servicio, tx } = crearServicio({
      aforoActual: 30,
      espacioPropioChico: { nombre: 'Laboratorio', capacidad: 35 },
    });

    const error = await servicio.update(SECCION_ID, { aforo: 40 }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as Error).message).toMatch(/Laboratorio/);
    expect(tx.seccion_grado_anio.update).not.toHaveBeenCalled();
  });

  it('subir el aforo sin espacios propios chicos se permite', async () => {
    const { servicio, tx } = crearServicio({ aforoActual: 30 });

    await servicio.update(SECCION_ID, { aforo: 40 });

    expect(tx.seccion_grado_anio.update).toHaveBeenCalled();
  });

  it('bajar el aforo no revisa los espacios propios', async () => {
    const { servicio, prisma } = crearServicio({ aforoActual: 30 });

    await servicio.update(SECCION_ID, { aforo: 20 });

    expect(prisma.bloque_horario.findFirst).not.toHaveBeenCalled();
  });

  it('sin clases heredadas no busca choques', async () => {
    const { servicio, prisma } = crearServicio({ horasHeredadas: [] });

    await servicio.update(SECCION_ID, { espacioId: ESPACIO_ID });

    expect(prisma.bloque_horario.findFirst).not.toHaveBeenCalled();
  });
});

describe('SeccionGradoAnioEntity: aula base en la respuesta', () => {
  it('expone el id y los datos del espacio cuando la sección tiene aula base', () => {
    const entidad = SeccionGradoAnioEntity.fromPrisma({
      ...registro(ESPACIO_ID, 30),
      espacio: {
        id: ESPACIO_ID,
        nombre: 'Aula 1.° A',
        capacidad: 35,
        tipo: 'AULA',
        descripcion: null,
        activo: true,
        fecha_creacion: new Date(),
        fecha_modificacion: new Date(),
      },
    } as never);

    expect(entidad.espacioId).toBe(ESPACIO_ID);
    expect(entidad.espacio).toEqual({ id: ESPACIO_ID, nombre: 'Aula 1.° A', capacidad: 35 });
  });

  it('sin aula base deja espacioId en null y sin espacio', () => {
    const entidad = SeccionGradoAnioEntity.fromPrisma(registro(null, 30) as never);

    expect(entidad.espacioId).toBeNull();
    expect(entidad.espacio).toBeNull();
  });
});
