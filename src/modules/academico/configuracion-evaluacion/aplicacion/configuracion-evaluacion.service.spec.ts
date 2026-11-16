import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { condicion_nivel_logro, tipo_registro } from '../dominio/configuracion-evaluacion.types.js';
import { ConfiguracionEvaluacionService } from './configuracion-evaluacion.service.js';

const ANIO_ID = '11111111-1111-4111-8111-111111111111';
const CONFIG_ID = '22222222-2222-4222-8222-222222222222';

const nivelesBd = [
  { id: 'ad', nombre: 'AD', valor_ordinal: 4, orden: 1, condicion: condicion_nivel_logro.APROBADO },
  { id: 'a', nombre: 'A', valor_ordinal: 3, orden: 2, condicion: condicion_nivel_logro.APROBADO },
  {
    id: 'b',
    nombre: 'B',
    valor_ordinal: 2,
    orden: 3,
    condicion: condicion_nivel_logro.APROBADO_REGULAR,
  },
  {
    id: 'c',
    nombre: 'C',
    valor_ordinal: 1,
    orden: 4,
    condicion: condicion_nivel_logro.DESAPROBADO,
  },
];

const rangosValidos = [
  { nivelLogroId: 'ad', valorMinimo: 18, valorMaximo: 20 },
  { nivelLogroId: 'a', valorMinimo: 14, valorMaximo: 17 },
  { nivelLogroId: 'b', valorMinimo: 11, valorMaximo: 13 },
  { nivelLogroId: 'c', valorMinimo: 0, valorMaximo: 10 },
];

/** Configuración cuantitativa tal como la devuelve Prisma, con los niveles incluidos. */
function configuracionGuardada(
  tipo: tipo_registro = tipo_registro.CUANTITATIVO,
  anioId: string = ANIO_ID,
) {
  return {
    id: CONFIG_ID,
    anio_escolar_id: anioId,
    tipo_registro: tipo,
    id_step: 1,
    valor_minimo: tipo === tipo_registro.CUANTITATIVO ? 0 : null,
    valor_maximo: tipo === tipo_registro.CUANTITATIVO ? 20 : null,
    equivalencia_nivel_logro:
      tipo === tipo_registro.CUANTITATIVO
        ? rangosValidos.map((rango) => ({
            nivel_logro_id: rango.nivelLogroId,
            valor_minimo: rango.valorMinimo,
            valor_maximo: rango.valorMaximo,
            nivel_logro: nivelesBd.find((nivel) => nivel.id === rango.nivelLogroId),
          }))
        : [],
  };
}

interface Escenario {
  anioId?: string;
  anio?: number;
  anioActivo?: string;
  configuracion?: ReturnType<typeof configuracionGuardada> | null;
  evidenciasCalificadas?: number;
  notasPeriodo?: number;
  notasAnuales?: number;
  periodosCerrados?: number;
  anioExiste?: boolean;
}

function crearServicio(escenario: Escenario = {}) {
  const anioId = escenario.anioId ?? ANIO_ID;
  const tx = {
    anio_escolar: { findUniqueOrThrow: vi.fn().mockResolvedValue({ anio: escenario.anio ?? 2027 }) },
    configuracion_evaluacion: { upsert: vi.fn().mockResolvedValue({ id: CONFIG_ID }) },
    equivalencia_nivel_logro: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 4 }),
    },
    componente_curricular: {
      findMany: vi.fn().mockResolvedValue([{ id: 'c1' }, { id: 'c2' }]),
    },
    seccion_grado_anio: {
      findMany: vi.fn().mockResolvedValue([{ grado_id: 'g1' }, { grado_id: 'g2' }]),
    },
    grado: {
      findMany: vi.fn().mockResolvedValue([{ id: 'g1' }, { id: 'g2' }]),
    },
    componente_grado: {
      createMany: vi.fn().mockResolvedValue({ count: 4 }),
    },
  };
  const prisma = {
    anio_escolar: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          escenario.anioExiste === false
            ? null
            : { id: anioId, anio: escenario.anio ?? 2027, activo: escenario.anioActivo ?? 'POR_ABRIR' },
        ),
    },
    configuracion_evaluacion: {
      findUnique: vi.fn().mockResolvedValue(escenario.configuracion ?? null),
    },
    nivel_logro: { findMany: vi.fn().mockResolvedValue(nivelesBd) },
    evidencia: { count: vi.fn().mockResolvedValue(escenario.evidenciasCalificadas ?? 0) },
    nota_competencia_periodo: { count: vi.fn().mockResolvedValue(escenario.notasPeriodo ?? 0) },
    nota_competencia_anual: { count: vi.fn().mockResolvedValue(escenario.notasAnuales ?? 0) },
    resultado_promocion: { count: vi.fn().mockResolvedValue(0) },
    periodo_academico: { count: vi.fn().mockResolvedValue(escenario.periodosCerrados ?? 0) },
    $transaction: vi.fn(async (callback: (cliente: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const servicio = new ConfiguracionEvaluacionService(prisma as unknown as PrismaService);
  return { servicio, prisma, tx };
}

describe('ConfiguracionEvaluacionService.obtenerPorAnioEscolar', () => {
  it('devuelve una configuración vacía si el año todavía no se configuró', async () => {
    const { servicio } = crearServicio();

    const resultado = await servicio.obtenerPorAnioEscolar(ANIO_ID);

    expect(resultado).toMatchObject({
      configurada: false,
      tipoRegistro: null,
      equivalencias: [],
      bloqueado: false,
    });
  });

  it('devuelve el régimen cuantitativo con su tabla y la nota mínima aprobatoria', async () => {
    const { servicio } = crearServicio({ configuracion: configuracionGuardada() });

    const resultado = await servicio.obtenerPorAnioEscolar(ANIO_ID);

    expect(resultado.tipoRegistro).toBe(tipo_registro.CUANTITATIVO);
    expect(resultado.equivalencias).toHaveLength(4);
    expect(resultado.notaMinimaAprobatoria).toBe(11);
  });

  it('responde 404 si el año escolar no existe', async () => {
    const { servicio } = crearServicio({ anioExiste: false });

    await expect(servicio.obtenerPorAnioEscolar(ANIO_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('no bloquea un año por abrir aunque sus periodos futuros figuren como CERRADO', async () => {
    const { servicio } = crearServicio({
      anioActivo: 'POR_ABRIR',
      configuracion: configuracionGuardada(),
      periodosCerrados: 3,
    });

    const resultado = await servicio.obtenerPorAnioEscolar(ANIO_ID);

    expect(resultado.bloqueado).toBe(false);
    expect(resultado.motivosBloqueo).toEqual([]);
  });

  it('en un año activo, un periodo cerrado sí cuenta como actas cerradas', async () => {
    const { servicio } = crearServicio({
      anioActivo: 'ACTIVO',
      configuracion: configuracionGuardada(),
      periodosCerrados: 1,
    });

    const resultado = await servicio.obtenerPorAnioEscolar(ANIO_ID);

    expect(resultado.motivosBloqueo).toEqual(['Ya se cerraron actas de este año escolar.']);
  });

  it('marca el régimen como bloqueado si hay evidencias calificadas', async () => {
    const { servicio } = crearServicio({
      configuracion: configuracionGuardada(),
      evidenciasCalificadas: 3,
    });

    const resultado = await servicio.obtenerPorAnioEscolar(ANIO_ID);

    expect(resultado.bloqueado).toBe(true);
    expect(resultado.motivosBloqueo).toEqual(['Ya existen evidencias calificadas.']);
  });
});

describe('ConfiguracionEvaluacionService.guardar', () => {
  it('guarda el régimen cuantitativo con 0 a 20 y reemplaza la tabla de equivalencias', async () => {
    const { servicio, tx } = crearServicio();

    await servicio.guardar(ANIO_ID, {
      tipoRegistro: tipo_registro.CUANTITATIVO,
      equivalencias: rangosValidos,
      idStep: 1,
    });

    expect(tx.configuracion_evaluacion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          tipo_registro: 'CUANTITATIVO',
          valor_minimo: 0,
          valor_maximo: 20,
        }),
      }),
    );
    expect(tx.equivalencia_nivel_logro.deleteMany).toHaveBeenCalled();
    expect(tx.equivalencia_nivel_logro.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ nivel_logro_id: 'ad', valor_minimo: 18, valor_maximo: 20 }),
      ]),
    });
  });

  it('rechaza con 400 una tabla con vacíos o solapamientos, sin escribir nada', async () => {
    const { servicio, prisma } = crearServicio();
    const tablaConVacio = rangosValidos.map((rango) =>
      rango.nivelLogroId === 'a' ? { ...rango, valorMinimo: 15 } : rango,
    );

    const intento = servicio.guardar(ANIO_ID, {
      tipoRegistro: tipo_registro.CUANTITATIVO,
      equivalencias: tablaConVacio,
    });

    await expect(intento).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('en régimen cualitativo no guarda tabla y borra la anterior', async () => {
    const { servicio, tx } = crearServicio({
      configuracion: configuracionGuardada(tipo_registro.CUANTITATIVO),
    });

    await servicio.guardar(ANIO_ID, { tipoRegistro: tipo_registro.CUALITATIVO });

    expect(tx.configuracion_evaluacion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          tipo_registro: 'CUALITATIVO',
          valor_minimo: null,
          valor_maximo: null,
        }),
      }),
    );
    expect(tx.equivalencia_nivel_logro.deleteMany).toHaveBeenCalled();
    expect(tx.equivalencia_nivel_logro.createMany).not.toHaveBeenCalled();
  });

  it('impide cambiar el régimen si ya hay calificaciones registradas', async () => {
    const { servicio, prisma } = crearServicio({
      configuracion: configuracionGuardada(tipo_registro.CUANTITATIVO),
      evidenciasCalificadas: 1,
    });

    const intento = servicio.guardar(ANIO_ID, { tipoRegistro: tipo_registro.CUALITATIVO });

    await expect(intento).rejects.toBeInstanceOf(ConflictException);
    await expect(intento).rejects.toThrow(/No se puede modificar el régimen de calificación/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('impide cambiar el regimen si existen notas de periodo persistidas', async () => {
    const { servicio, prisma } = crearServicio({
      configuracion: configuracionGuardada(tipo_registro.CUALITATIVO),
      notasPeriodo: 1,
    });

    await expect(
      servicio.guardar(ANIO_ID, {
        tipoRegistro: tipo_registro.CUANTITATIVO,
        equivalencias: rangosValidos,
      }),
    ).rejects.toThrow(/Ya existen notas de competencias registradas/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('impide cambiar el regimen si existen notas anuales persistidas', async () => {
    const { servicio, prisma } = crearServicio({
      configuracion: configuracionGuardada(tipo_registro.CUALITATIVO),
      notasAnuales: 1,
    });

    await expect(
      servicio.guardar(ANIO_ID, {
        tipoRegistro: tipo_registro.CUANTITATIVO,
        equivalencias: rangosValidos,
      }),
    ).rejects.toThrow(/Ya existen notas de competencias registradas/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('mantiene aislada la configuracion entre dos anios escolares', async () => {
    const anio2026Id = '66666666-6666-4666-8666-666666666666';
    const anio2027Id = '77777777-7777-4777-8777-777777777777';
    const anio2026 = crearServicio({
      anioId: anio2026Id,
      anio: 2026,
      configuracion: configuracionGuardada(tipo_registro.CUANTITATIVO, anio2026Id),
    });
    const anio2027 = crearServicio({
      anioId: anio2027Id,
      anio: 2027,
      configuracion: configuracionGuardada(tipo_registro.CUALITATIVO, anio2027Id),
    });

    await anio2027.servicio.guardar(anio2027Id, {
      tipoRegistro: tipo_registro.CUALITATIVO,
      idStep: 1,
    });

    const configuracion2026 = await anio2026.servicio.obtenerPorAnioEscolar(anio2026Id);
    const configuracion2027 = await anio2027.servicio.obtenerPorAnioEscolar(anio2027Id);

    expect(configuracion2026.tipoRegistro).toBe(tipo_registro.CUANTITATIVO);
    expect(configuracion2026.equivalencias).toHaveLength(4);
    expect(configuracion2027.tipoRegistro).toBe(tipo_registro.CUALITATIVO);
    expect(configuracion2027.equivalencias).toEqual([]);
    expect(anio2027.tx.configuracion_evaluacion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { anio_escolar_id: anio2027Id } }),
    );
    expect(anio2026.tx.configuracion_evaluacion.upsert).not.toHaveBeenCalled();
  });

  it('impide cambiar la tabla si ya se cerraron actas', async () => {
    const { servicio } = crearServicio({
      anioActivo: 'ACTIVO',
      configuracion: configuracionGuardada(),
      periodosCerrados: 1,
    });
    const otraTabla = [
      { nivelLogroId: 'ad', valorMinimo: 19, valorMaximo: 20 },
      { nivelLogroId: 'a', valorMinimo: 14, valorMaximo: 18 },
      { nivelLogroId: 'b', valorMinimo: 11, valorMaximo: 13 },
      { nivelLogroId: 'c', valorMinimo: 0, valorMaximo: 10 },
    ];

    await expect(
      servicio.guardar(ANIO_ID, {
        tipoRegistro: tipo_registro.CUANTITATIVO,
        equivalencias: otraTabla,
      }),
    ).rejects.toThrow(/Ya se cerraron actas/);
  });

  it('permite guardar lo mismo (avanzar de paso) aunque ya haya notas', async () => {
    const { servicio, tx } = crearServicio({
      configuracion: configuracionGuardada(),
      evidenciasCalificadas: 5,
    });

    await servicio.guardar(ANIO_ID, {
      tipoRegistro: tipo_registro.CUANTITATIVO,
      equivalencias: rangosValidos,
      idStep: 2,
    });

    expect(tx.configuracion_evaluacion.upsert).toHaveBeenCalled();
    expect(tx.equivalencia_nivel_logro.deleteMany).not.toHaveBeenCalled();
    expect(tx.equivalencia_nivel_logro.createMany).not.toHaveBeenCalled();
  });

  it('impide modificar el régimen de un año escolar cerrado', async () => {
    const { servicio } = crearServicio({
      anioActivo: 'CERRADO',
      configuracion: configuracionGuardada(tipo_registro.CUANTITATIVO),
    });

    await expect(
      servicio.guardar(ANIO_ID, { tipoRegistro: tipo_registro.CUALITATIVO }),
    ).rejects.toThrow(/ya está cerrado/);
  });

  it('vincula automáticamente todos los componentes con los grados cuando idStep es 4', async () => {
    const { servicio, tx } = crearServicio({
      configuracion: configuracionGuardada(),
    });

    await servicio.guardar(ANIO_ID, {
      tipoRegistro: tipo_registro.CUANTITATIVO,
      equivalencias: rangosValidos,
      idStep: 4,
    });

    expect(tx.componente_curricular.findMany).toHaveBeenCalled();
    expect(tx.grado.findMany).toHaveBeenCalledWith({
      where: { vigente: true, fecha_eliminacion: null },
      select: { id: true },
    });
    expect(tx.componente_grado.createMany).toHaveBeenCalledWith({
      data: [
        { componente_curricular_id: 'c1', grado_id: 'g1' },
        { componente_curricular_id: 'c1', grado_id: 'g2' },
        { componente_curricular_id: 'c2', grado_id: 'g1' },
        { componente_curricular_id: 'c2', grado_id: 'g2' },
      ],
      skipDuplicates: true,
    });
  });

  it('no vincula componentes cuando idStep es 1 o 2', async () => {
    const { servicio, tx } = crearServicio({
      configuracion: configuracionGuardada(),
    });

    await servicio.guardar(ANIO_ID, {
      tipoRegistro: tipo_registro.CUANTITATIVO,
      equivalencias: rangosValidos,
      idStep: 1,
    });

    expect(tx.componente_grado.createMany).not.toHaveBeenCalled();
  });
});
