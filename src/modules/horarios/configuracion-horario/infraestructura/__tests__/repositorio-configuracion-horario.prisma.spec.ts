import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../../../prisma/prisma.service.js';
import { generarFranjas } from '../../dominio/reglas/generador-franjas.js';
import type { ParametrosHorario } from '../../dominio/tipos/configuracion-horario.types.js';
import { CodigoErrorConfiguracion } from '../../dominio/errores/codigo-error-configuracion.js';
import { ErrorConfiguracion } from '../../dominio/errores/error-configuracion.js';
import { RepositorioConfiguracionHorarioPrisma } from '../repositorio-configuracion-horario.prisma.js';
import { EstadoAnioEscolar } from '../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';

/**
 * Pruebas con una transacción simulada: verifican qué escribe el repositorio y en qué orden, sin
 * tocar la base de datos.
 */

const ANIO_ID = 'anio-1';
const CONFIGURACION_ID = 'config-1';

const PARAMETROS: ParametrosHorario = {
  horaInicio: '08:00',
  duracionHoraMin: 50,
  cantidadHoras: 3,
  recesos: [{ despuesDeHora: 2, duracionMin: 30 }],
};

const hora = (texto: string): Date => new Date(`1970-01-01T${texto}:00.000Z`);

const registroAnio = {
  id: ANIO_ID,
  anio: 2027,
  fecha_inicio: new Date('2027-03-15T00:00:00.000Z'),
  activo: EstadoAnioEscolar.POR_ABRIR,
};

function registroGuardado(): unknown {
  return {
    id: CONFIGURACION_ID,
    hora_inicio_jornada: hora('08:00'),
    duracion_hora_pedagogica: 50,
    cantidad_horas_pedagogicas: 3,
    franja_horaria: [
      { id: 'f1', orden: 1, hora_inicio: hora('08:00'), hora_fin: hora('08:50') },
      { id: 'f2', orden: 2, hora_inicio: hora('08:50'), hora_fin: hora('09:40') },
      { id: 'f3', orden: 3, hora_inicio: hora('10:10'), hora_fin: hora('11:00') },
    ],
    receso: [{ despues_de_hora_pedagogica: 2, duracion: 30 }],
    anio_escolar: {
      anio: 2027,
      fecha_inicio: registroAnio.fecha_inicio,
      activo: EstadoAnioEscolar.POR_ABRIR,
    },
  };
}

function crearEntorno(franjasExistentes: Array<{ id: string; orden: number }> | null) {
  const tx = {
    anio_escolar: { findUnique: vi.fn().mockResolvedValue(registroAnio) },
    configuracion_horario: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          franjasExistentes ? { id: CONFIGURACION_ID, franja_horaria: franjasExistentes } : null,
        ),
      update: vi.fn().mockResolvedValue({ id: CONFIGURACION_ID }),
      create: vi.fn().mockResolvedValue({ id: CONFIGURACION_ID }),
      findUniqueOrThrow: vi.fn().mockResolvedValue(registroGuardado()),
    },
    horario: { count: vi.fn().mockResolvedValue(4) },
    bloque_horario: { findFirst: vi.fn().mockResolvedValue(null) },
    franja_horaria: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      update: vi.fn().mockResolvedValue({}),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    receso: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const prisma = {
    $transaction: vi.fn((funcion: (cliente: typeof tx) => unknown) => funcion(tx)),
    configuracion_horario: { findUnique: vi.fn() },
    horario: { count: vi.fn() },
  };
  const repositorio = new RepositorioConfiguracionHorarioPrisma(prisma as unknown as PrismaService);
  return { tx, prisma, repositorio };
}

const editable = (): void => undefined;

describe('RepositorioConfiguracionHorarioPrisma.obtener', () => {
  it('devuelve null si el año no tiene configuración', async () => {
    const { prisma, repositorio } = crearEntorno(null);
    prisma.configuracion_horario.findUnique.mockResolvedValue(null);

    expect(await repositorio.obtener(ANIO_ID)).toBeNull();
    expect(prisma.horario.count).not.toHaveBeenCalled();
  });

  it('devuelve la jornada con las horas como texto y la cantidad de horarios armados', async () => {
    const { prisma, repositorio } = crearEntorno(null);
    prisma.configuracion_horario.findUnique.mockResolvedValue(registroGuardado());
    prisma.horario.count.mockResolvedValue(2);

    const jornada = await repositorio.obtener(ANIO_ID);

    expect(jornada).toEqual({
      anio: 2027,
      estadoAnio: EstadoAnioEscolar.POR_ABRIR,
      fechaInicioClases: '2027-03-15',
      horaInicio: '08:00',
      duracionHoraMin: 50,
      cantidadHoras: 3,
      recesos: [{ despuesDeHora: 2, duracionMin: 30 }],
      franjas: [
        { id: 'f1', orden: 1, horaInicio: '08:00', horaFin: '08:50' },
        { id: 'f2', orden: 2, horaInicio: '08:50', horaFin: '09:40' },
        { id: 'f3', orden: 3, horaInicio: '10:10', horaFin: '11:00' },
      ],
      horariosArmados: 2,
    });
  });
});

describe('RepositorioConfiguracionHorarioPrisma.guardar', () => {
  const franjas = generarFranjas(PARAMETROS);

  it('rechaza un año inexistente sin escribir nada', async () => {
    const { tx, repositorio } = crearEntorno(null);
    tx.anio_escolar.findUnique.mockResolvedValue(null);

    const error = await repositorio
      .guardar(ANIO_ID, PARAMETROS, franjas, editable)
      .catch((fallo: unknown) => fallo);

    expect((error as ErrorConfiguracion).codigo).toBe(CodigoErrorConfiguracion.ANIO_NO_ENCONTRADO);
    expect(tx.configuracion_horario.create).not.toHaveBeenCalled();
  });

  it('aplica la regla de edición sobre el año leído y no escribe si la rechaza', async () => {
    const { tx, repositorio } = crearEntorno(null);
    const verificar = vi.fn(() => {
      throw ErrorConfiguracion.anioCerrado();
    });

    await expect(repositorio.guardar(ANIO_ID, PARAMETROS, franjas, verificar)).rejects.toThrow(
      'El año escolar está cerrado',
    );

    expect(verificar).toHaveBeenCalledWith({
      estado: EstadoAnioEscolar.POR_ABRIR,
      fechaInicio: '2027-03-15',
    });
    expect(tx.configuracion_horario.create).not.toHaveBeenCalled();
    expect(tx.franja_horaria.createMany).not.toHaveBeenCalled();
  });

  it('crea la configuración, los recesos y todas las franjas cuando el año no tenía jornada', async () => {
    const { tx, repositorio } = crearEntorno(null);

    await repositorio.guardar(ANIO_ID, PARAMETROS, franjas, editable);

    expect(tx.configuracion_horario.create).toHaveBeenCalledWith({
      data: {
        anio_escolar_id: ANIO_ID,
        hora_inicio_jornada: hora('08:00'),
        duracion_hora_pedagogica: 50,
        cantidad_horas_pedagogicas: 3,
      },
    });
    expect(tx.configuracion_horario.update).not.toHaveBeenCalled();
    expect(tx.receso.createMany).toHaveBeenCalledWith({
      data: [
        { configuracion_horario_id: CONFIGURACION_ID, despues_de_hora_pedagogica: 2, duracion: 30 },
      ],
    });
    expect(tx.franja_horaria.update).not.toHaveBeenCalled();
    expect(tx.franja_horaria.createMany).toHaveBeenCalledWith({
      data: [
        {
          configuracion_horario_id: CONFIGURACION_ID,
          orden: 1,
          hora_inicio: hora('08:00'),
          hora_fin: hora('08:50'),
        },
        {
          configuracion_horario_id: CONFIGURACION_ID,
          orden: 2,
          hora_inicio: hora('08:50'),
          hora_fin: hora('09:40'),
        },
        {
          configuracion_horario_id: CONFIGURACION_ID,
          orden: 3,
          hora_inicio: hora('10:10'),
          hora_fin: hora('11:00'),
        },
      ],
    });
  });

  it('actualiza en su sitio las franjas existentes, por orden, para conservar su identificador', async () => {
    const { tx, repositorio } = crearEntorno([
      { id: 'f1', orden: 1 },
      { id: 'f2', orden: 2 },
      { id: 'f3', orden: 3 },
    ]);

    await repositorio.guardar(ANIO_ID, PARAMETROS, franjas, editable);

    expect(tx.franja_horaria.update).toHaveBeenCalledTimes(3);
    expect(tx.franja_horaria.update).toHaveBeenCalledWith({
      where: { id: 'f3' },
      data: { hora_inicio: hora('10:10'), hora_fin: hora('11:00') },
    });
    expect(tx.franja_horaria.deleteMany).not.toHaveBeenCalled();
    expect(tx.franja_horaria.createMany).not.toHaveBeenCalled();
    expect(tx.configuracion_horario.create).not.toHaveBeenCalled();
    expect(tx.configuracion_horario.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: CONFIGURACION_ID } }),
    );
  });

  it('crea solo las franjas que faltan cuando aumenta la cantidad de horas', async () => {
    const { tx, repositorio } = crearEntorno([
      { id: 'f1', orden: 1 },
      { id: 'f2', orden: 2 },
    ]);

    await repositorio.guardar(ANIO_ID, PARAMETROS, franjas, editable);

    expect(tx.franja_horaria.update).toHaveBeenCalledTimes(2);
    expect(tx.franja_horaria.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ orden: 3 })],
    });
  });

  it('borra las franjas sobrantes cuando se reduce la cantidad y nadie las usa', async () => {
    const { tx, repositorio } = crearEntorno([
      { id: 'f1', orden: 1 },
      { id: 'f2', orden: 2 },
      { id: 'f3', orden: 3 },
      { id: 'f4', orden: 4 },
    ]);

    await repositorio.guardar(ANIO_ID, PARAMETROS, franjas, editable);

    expect(tx.franja_horaria.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['f4'] } } });
    expect(tx.franja_horaria.update).toHaveBeenCalledTimes(3);
  });

  it('rechaza con FRANJA_EN_USO si un horario ya usa una franja que se quitaría', async () => {
    const { tx, repositorio } = crearEntorno([
      { id: 'f1', orden: 1 },
      { id: 'f2', orden: 2 },
      { id: 'f3', orden: 3 },
      { id: 'f4', orden: 4 },
    ]);
    tx.bloque_horario.findFirst.mockResolvedValue({ franja_horaria_id: 'f4' });

    const error = await repositorio
      .guardar(ANIO_ID, PARAMETROS, franjas, editable)
      .catch((fallo: unknown) => fallo);

    expect(error).toBeInstanceOf(ErrorConfiguracion);
    expect((error as ErrorConfiguracion).codigo).toBe(CodigoErrorConfiguracion.FRANJA_EN_USO);
    expect((error as ErrorConfiguracion).detalle).toEqual({ horariosArmados: 4, orden: 4 });
    expect(tx.franja_horaria.deleteMany).not.toHaveBeenCalled();
    expect(tx.configuracion_horario.update).not.toHaveBeenCalled();
  });

  it('responde FRANJA_EN_USO si la clave foránea impide borrar una franja ocupada mientras tanto', async () => {
    const { tx, repositorio } = crearEntorno([
      { id: 'f1', orden: 1 },
      { id: 'f2', orden: 2 },
      { id: 'f3', orden: 3 },
      { id: 'f4', orden: 4 },
    ]);
    tx.franja_horaria.deleteMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('clave foránea', {
        code: 'P2003',
        clientVersion: 'prueba',
      }),
    );

    const error = await repositorio
      .guardar(ANIO_ID, PARAMETROS, franjas, editable)
      .catch((fallo: unknown) => fallo);

    expect(error).toBeInstanceOf(ErrorConfiguracion);
    expect((error as ErrorConfiguracion).codigo).toBe(CodigoErrorConfiguracion.FRANJA_EN_USO);
    expect(tx.configuracion_horario.update).not.toHaveBeenCalled();
  });

  it('deja pasar sin cambios cualquier otro error al borrar franjas', async () => {
    const { tx, repositorio } = crearEntorno([
      { id: 'f1', orden: 1 },
      { id: 'f2', orden: 2 },
      { id: 'f3', orden: 3 },
      { id: 'f4', orden: 4 },
    ]);
    const inesperado = new Error('conexión perdida');
    tx.franja_horaria.deleteMany.mockRejectedValue(inesperado);

    await expect(repositorio.guardar(ANIO_ID, PARAMETROS, franjas, editable)).rejects.toBe(
      inesperado,
    );
  });

  it('devuelve la jornada guardada con la cantidad de horarios armados', async () => {
    const { repositorio } = crearEntorno(null);

    const jornada = await repositorio.guardar(ANIO_ID, PARAMETROS, franjas, editable);

    expect(jornada).toMatchObject({
      anio: 2027,
      horaInicio: '08:00',
      cantidadHoras: 3,
      horariosArmados: 4,
    });
    expect(jornada.franjas.map((franja) => franja.id)).toEqual(['f1', 'f2', 'f3']);
  });

  it('no crea recesos cuando la jornada no tiene ninguno, pero sí borra los anteriores', async () => {
    const { tx, repositorio } = crearEntorno(null);

    await repositorio.guardar(ANIO_ID, { ...PARAMETROS, recesos: [] }, franjas, editable);

    expect(tx.receso.deleteMany).toHaveBeenCalledWith({
      where: { configuracion_horario_id: CONFIGURACION_ID },
    });
    expect(tx.receso.createMany).not.toHaveBeenCalled();
  });
});
