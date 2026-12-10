import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  estado_asignacion_periodo_enum,
  estado_entregable,
  estado_evidencia,
  estado_periodo,
  tipo_registro,
} from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { GuardarCalificacionesDto } from '../api/dto/guardar-calificaciones.dto.js';
import { CalificacionesService } from './calificaciones.service.js';

const CUENTA_ID = '11111111-1111-4111-8111-111111111111';
const DOCENTE_ID = '22222222-2222-4222-8222-222222222222';
const ENTREGABLE_ID = '33333333-3333-4333-8333-333333333333';
const MATRICULA_ID = '44444444-4444-4444-8444-444444444444';
const OTRA_MATRICULA_ID = '55555555-5555-4555-8555-555555555555';

interface Escenario {
  estado?: estado_entregable;
  existe?: boolean;
  propio?: boolean;
  padre?: boolean;
  calificada?: boolean;
  configurada?: boolean;
  tipoRegistro?: tipo_registro;
  finalizado?: boolean;
  periodoEstado?: estado_periodo;
}

function crearServicio(escenario: Escenario = {}) {
  const entregable = {
    id: ENTREGABLE_ID,
    asignacion_curso_id: 'curso',
    periodo_academico_id: 'periodo',
    periodo_academico: {
      id: 'periodo',
      estado: estado_periodo.ABIERTO,
      fecha_inicio: new Date('2026-03-01'),
      fecha_fin: new Date('2026-05-15'),
    },
    titulo: 'Evaluación de matemática',
    descripcion: 'Resolver los ejercicios',
    estado: escenario.estado ?? estado_entregable.HABILITADO,
    fecha_eliminacion: null,
    fecha_limite: null,
    peso_componente: 100,
    competencia: null,
    other_entregable: escenario.padre ? [{ id: 'hijo' }] : [],
    asignacion_curso: {
      id: 'curso',
      docente_id: escenario.propio === false ? 'otro-docente' : DOCENTE_ID,
      docente_componente: {
        componente_curricular: {
          nombre: 'Matemática',
          area_curricular_id: 'area-matematica',
        },
      },
      horario: {
        seccion_grado_anio: {
          id: 'seccion',
          nombre: 'A',
          grado: { nombre: 'Primero' },
          anio_escolar_id: 'anio',
          anio_escolar: {
            anio: 2026,
            configuracion_evaluacion:
              escenario.configurada === false
                ? null
                : {
                    tipo_registro: escenario.tipoRegistro ?? tipo_registro.CUANTITATIVO,
                    valor_minimo: 0,
                    valor_maximo: 20,
                    equivalencia_nivel_logro: [{ nivel_logro: { nombre: 'A' } }],
                  },
          },
        },
      },
    },
  };
  const matricula = {
    id: MATRICULA_ID,
    estudiante: {
      codigo_estudiante: 'E001',
      persona: { apellido_paterno: 'Pérez', nombres: 'Ana' },
    },
    evidencia: escenario.calificada
      ? [
          {
            estado: estado_evidencia.CALIFICADA,
            nota_original: 12,
            nivel_logro: null,
          },
        ]
      : [],
  };
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue({ estado: escenario.periodoEstado ?? 'ABIERTO' }),
    },
    estado_asignacion_periodo: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          escenario.finalizado ? { estado: estado_asignacion_periodo_enum.FINALIZADO } : null,
        ),
    },
    evidencia: {
      upsert: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    nivel_logro: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'nivel-a' }) },
  };
  const prisma = {
    cuenta_usuario: { findUnique: vi.fn().mockResolvedValue({ persona_id: 'persona' }) },
    docente: { findFirst: vi.fn().mockResolvedValue({ id: DOCENTE_ID }) },
    entregable: {
      findFirst: vi.fn().mockResolvedValue(escenario.existe === false ? null : entregable),
      findMany: vi.fn().mockResolvedValue([]),
    },
    matricula: {
      findMany: vi.fn().mockResolvedValue([matricula]),
      count: vi.fn().mockResolvedValue(1),
    },
    asignacion_curso: { findMany: vi.fn().mockResolvedValue([]) },
    nivel_logro: { findMany: vi.fn().mockResolvedValue([{ nombre: 'A' }]) },
    $transaction: vi.fn(async (callback: (cliente: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const exoneraciones = { verificarCoberturasPorLote: vi.fn().mockResolvedValue(new Map()) };
  const servicio = new CalificacionesService(
    prisma as unknown as PrismaService,
    exoneraciones as never,
  );
  return { servicio, prisma, tx, entregable, matricula, exoneraciones };
}

const operaciones: { nombre: string; dto: GuardarCalificacionesDto; calificada: boolean }[] = [
  {
    nombre: 'registrar',
    dto: { resultados: [{ matriculaId: MATRICULA_ID, nota: 16 }] },
    calificada: false,
  },
  {
    nombre: 'modificar',
    dto: { resultados: [{ matriculaId: MATRICULA_ID, nota: 18 }] },
    calificada: true,
  },
  { nombre: 'eliminar', dto: { eliminar: [MATRICULA_ID] }, calificada: true },
  {
    nombre: 'guardar un lote',
    dto: {
      resultados: [
        { matriculaId: MATRICULA_ID, nota: 16 },
        { matriculaId: OTRA_MATRICULA_ID, nota: 17 },
      ],
    },
    calificada: false,
  },
  {
    nombre: 'procesar un lote mixto',
    dto: { resultados: [{ matriculaId: MATRICULA_ID, nota: 18 }], eliminar: [MATRICULA_ID] },
    calificada: true,
  },
];

describe.each([estado_entregable.BORRADOR, estado_entregable.CERRADO])(
  'Escritura de notas en %s',
  (estado) => {
    it.each(operaciones)('impide $nombre sin iniciar escrituras', async ({ dto, calificada }) => {
      const { servicio, prisma, tx, matricula } = crearServicio({ estado, calificada });
      prisma.matricula.findMany.mockResolvedValue([
        matricula,
        { ...matricula, id: OTRA_MATRICULA_ID },
      ]);

      await expect(servicio.guardar(ENTREGABLE_ID, CUENTA_ID, dto)).rejects.toMatchObject({
        status: 400,
        message: expect.stringContaining(estado),
      });

      expect(prisma.matricula.findMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.evidencia.upsert).not.toHaveBeenCalled();
      expect(tx.evidencia.deleteMany).not.toHaveBeenCalled();
    });
  },
);

describe('CalificacionesService.obtener', () => {
  it('rechaza el acceso directo a un borrador desde Registro de notas', async () => {
    const { servicio, prisma } = crearServicio({ estado: estado_entregable.BORRADOR });

    await expect(servicio.obtener(ENTREGABLE_ID, CUENTA_ID)).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('BORRADOR'),
    });
    expect(prisma.matricula.findMany).not.toHaveBeenCalled();
  });

  it.each([estado_entregable.HABILITADO, estado_entregable.CERRADO])(
    'conserva la consulta autorizada de %s',
    async (estado) => {
      const { servicio, prisma } = crearServicio({ estado, calificada: true });

      const detalle = await servicio.obtener(ENTREGABLE_ID, CUENTA_ID);

      expect(detalle.entregable.id).toBe(ENTREGABLE_ID);
      expect(detalle.estudiantes[0]).toMatchObject({
        matriculaId: MATRICULA_ID,
        nota: 12,
        estado: 'CALIFICADA',
      });
      expect(prisma.entregable.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: ENTREGABLE_ID, fecha_eliminacion: null },
          include: expect.objectContaining({
            other_entregable: { where: { fecha_eliminacion: null } },
          }),
        }),
      );
      expect(prisma.matricula.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { seccion_grado_anio_id: 'seccion', estado: 'CONFIRMADA' },
          include: expect.objectContaining({
            evidencia: { where: { entregable_id: ENTREGABLE_ID }, include: { nivel_logro: true } },
          }),
        }),
      );
    },
  );

  it('no expone en la hoja la competencia heredada del padre, pero la conserva para cobertura', async () => {
    const { servicio, prisma, exoneraciones } = crearServicio({ calificada: true });
    prisma.entregable.findMany.mockResolvedValue([
      {
        id: 'padre',
        titulo: 'Unidad de indagacion',
        entregable_padre_id: null,
        competencia_id: 'competencia-indaga',
        competencia: { id: 'competencia-indaga', nombre: 'Indaga' },
      },
      {
        id: ENTREGABLE_ID,
        titulo: 'Hoja A',
        entregable_padre_id: 'padre',
        competencia_id: null,
        competencia: null,
      },
    ]);

    const detalle = await servicio.obtener(ENTREGABLE_ID, CUENTA_ID);

    expect(detalle.entregable.competencia).toBeNull();
    expect(exoneraciones.verificarCoberturasPorLote).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        hojas: [
          expect.objectContaining({
            id: ENTREGABLE_ID,
            competenciasIds: ['competencia-indaga'],
          }),
        ],
      }),
    );
  });
});

describe.each(['obtener', 'guardar'] as const)('Validaciones compartidas: %s', (operacion) => {
  const ejecutar = (servicio: CalificacionesService) =>
    operacion === 'obtener'
      ? servicio.obtener(ENTREGABLE_ID, CUENTA_ID)
      : servicio.guardar(ENTREGABLE_ID, CUENTA_ID, operaciones[0].dto);

  it('responde 404 cuando el entregable no existe o fue eliminado', async () => {
    const { servicio, prisma } = crearServicio({ existe: false });
    await expect(ejecutar(servicio)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.entregable.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ENTREGABLE_ID, fecha_eliminacion: null } }),
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(Object.values(estado_entregable))(
    'responde 403 para un curso ajeno en estado %s',
    async (estado) => {
      const { servicio, prisma } = crearServicio({ estado, propio: false });
      await expect(ejecutar(servicio)).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.matricula.findMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('rechaza un entregable padre aunque esté habilitado', async () => {
    const { servicio, prisma } = crearServicio({ padre: true });
    await expect(ejecutar(servicio)).rejects.toThrow('Solo se pueden calificar entregables hoja');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('exige un perfil docente activo', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.docente.findFirst.mockResolvedValue(null);
    await expect(ejecutar(servicio)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.docente.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { persona_id: 'persona', activo: true } }),
    );
    expect(prisma.entregable.findFirst).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('CalificacionesService.guardar en HABILITADO', () => {
  it('rechaza modificar evidencias si el periodo está CERRADO', async () => {
    const { servicio, tx } = crearServicio({ periodoEstado: estado_periodo.CERRADO });

    await expect(
      servicio.guardar(ENTREGABLE_ID, CUENTA_ID, operaciones[0].dto),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.evidencia.upsert).not.toHaveBeenCalled();
    expect(tx.evidencia.deleteMany).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'registra o modifica una nota autorizada (nota previa: %s)',
    async (calificada) => {
      const { servicio, prisma, tx } = crearServicio({ calificada });

      await expect(
        servicio.guardar(ENTREGABLE_ID, CUENTA_ID, operaciones[0].dto),
      ).resolves.toMatchObject({ guardados: 1 });

      expect(prisma.$transaction).toHaveBeenCalledOnce();
      expect(tx.evidencia.upsert).toHaveBeenCalledWith({
        where: {
          matricula_id_entregable_id: { matricula_id: MATRICULA_ID, entregable_id: ENTREGABLE_ID },
        },
        create: {
          matricula_id: MATRICULA_ID,
          entregable_id: ENTREGABLE_ID,
          nota_original: 16,
          nivel_logro_id: null,
          estado: 'CALIFICADA',
        },
        update: {
          nota_original: 16,
          nivel_logro_id: null,
          estado: 'CALIFICADA',
          fecha_modificacion: expect.any(Date),
        },
      });
    },
  );

  it('conserva el registro cualitativo', async () => {
    const { servicio, tx } = crearServicio({ tipoRegistro: tipo_registro.CUALITATIVO });
    await servicio.guardar(ENTREGABLE_ID, CUENTA_ID, {
      resultados: [{ matriculaId: MATRICULA_ID, nivel: 'A' }],
    });
    expect(tx.nivel_logro.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { nombre: 'A' },
      select: { id: true },
    });
    expect(tx.evidencia.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ nota_original: null, nivel_logro_id: 'nivel-a' }),
      }),
    );
  });

  it('conserva la eliminación autorizada de una nota calificada', async () => {
    const { servicio, tx } = crearServicio({ calificada: true });
    await servicio.guardar(ENTREGABLE_ID, CUENTA_ID, { eliminar: [MATRICULA_ID] });
    expect(tx.evidencia.deleteMany).toHaveBeenCalledWith({
      where: { matricula_id: MATRICULA_ID, entregable_id: ENTREGABLE_ID },
    });
    expect(tx.evidencia.upsert).not.toHaveBeenCalled();
  });

  it('exige la configuración de evaluación del año de la sección', async () => {
    const { servicio, prisma } = crearServicio({ configurada: false });
    await expect(
      servicio.guardar(ENTREGABLE_ID, CUENTA_ID, operaciones[0].dto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  const lotesInvalidos: { nombre: string; dto: GuardarCalificacionesDto }[] = [
    { nombre: 'matrícula ajena tras una válida', dto: operaciones[3].dto },
    {
      nombre: 'eliminación ajena junto con un registro válido',
      dto: { resultados: operaciones[0].dto.resultados, eliminar: [OTRA_MATRICULA_ID] },
    },
    {
      nombre: 'nota fuera de rango tras una válida',
      dto: {
        resultados: [
          { matriculaId: MATRICULA_ID, nota: 16 },
          { matriculaId: OTRA_MATRICULA_ID, nota: 21 },
        ],
      },
    },
    {
      nombre: 'matrícula duplicada',
      dto: {
        resultados: [
          { matriculaId: MATRICULA_ID, nota: 16 },
          { matriculaId: MATRICULA_ID, nota: 17 },
        ],
      },
    },
    { nombre: 'eliminar un resultado sin calificar', dto: { eliminar: [MATRICULA_ID] } },
  ];

  it.each(lotesInvalidos)('rechaza el lote completo: $nombre', async ({ dto }) => {
    const { servicio, prisma, tx, matricula } = crearServicio();
    // La segunda matrícula existe en la sección solo en el caso de rango inválido.
    if (dto.resultados?.some((resultado) => resultado.nota === 21)) {
      prisma.matricula.findMany.mockResolvedValue([
        matricula,
        { ...matricula, id: OTRA_MATRICULA_ID },
      ]);
    }
    await expect(servicio.guardar(ENTREGABLE_ID, CUENTA_ID, dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.evidencia.upsert).not.toHaveBeenCalled();
    expect(tx.evidencia.deleteMany).not.toHaveBeenCalled();
  });
});

describe('CalificacionesService - bloqueo por asignacion FINALIZADA', () => {
  it('rechaza registrar o eliminar notas sin iniciar escrituras', async () => {
    const { servicio, tx } = crearServicio({ finalizado: true, calificada: true });

    await expect(
      servicio.guardar(ENTREGABLE_ID, CUENTA_ID, {
        resultados: [{ matriculaId: MATRICULA_ID, nota: 18 }],
        eliminar: [MATRICULA_ID],
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(tx.evidencia.upsert).not.toHaveBeenCalled();
    expect(tx.evidencia.deleteMany).not.toHaveBeenCalled();
  });
});

describe('CalificacionesService.listar', () => {
  it('consulta solo cursos propios y entregables no borradores ni eliminados, y excluye padres', async () => {
    const { servicio, prisma, entregable } = crearServicio();
    prisma.asignacion_curso.findMany.mockResolvedValue([
      {
        ...entregable.asignacion_curso,
        entregable: [
          { ...entregable, evidencia: [] },
          { ...entregable, id: 'cerrado', estado: estado_entregable.CERRADO, evidencia: [] },
          { ...entregable, id: 'padre', other_entregable: [{ id: 'hijo' }], evidencia: [] },
        ],
      },
    ]);

    const lista = await servicio.listar(CUENTA_ID);

    expect(lista.map((item) => item.id)).toEqual([ENTREGABLE_ID, 'cerrado']);
    expect(prisma.asignacion_curso.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { docente_id: DOCENTE_ID },
        include: expect.objectContaining({
          entregable: {
            where: { fecha_eliminacion: null, estado: { not: 'BORRADOR' } },
            include: expect.objectContaining({
              other_entregable: { where: { fecha_eliminacion: null } },
              evidencia: true,
            }),
          },
        }),
      }),
    );
  });
});
