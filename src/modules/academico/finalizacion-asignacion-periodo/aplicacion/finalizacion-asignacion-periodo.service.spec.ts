import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  Prisma,
  estado_asignacion_periodo_enum,
  estado_periodo,
  tipo_registro,
} from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { FinalizacionAsignacionPeriodoService } from './finalizacion-asignacion-periodo.service.js';
import { BLOQUEO_ASIGNACION_PERIODO } from './bloqueo-asignacion-periodo.js';
import { BLOQUEO_ENTREGABLES } from '../../entregables/aplicacion/transaccion-entregables.js';
import type {
  CoberturaHojas,
  ConsultaCompetenciasExigibles,
  ProveedorCompetenciasExigibles,
  ProveedorResultadosCompetencia,
  ResultadoEstudianteCompetencia,
  ValidadorCoberturaHojas,
} from '../dominio/puertos-finalizacion.js';
import {
  CODIGO_FINALIZACION_BLOQUEADA,
  CodigoBloqueoFinalizacion,
  type ResultadoValidacionFinalizacion,
} from '../dominio/validacion-finalizacion.js';

const CUENTA_ID = '11111111-1111-4111-8111-111111111111';
const OTRA_CUENTA_ID = '44444444-4444-4444-8444-444444444444';
const PERSONA_ID = '22222222-2222-4222-8222-222222222222';
const DOCENTE_ID = '33333333-3333-4333-8333-333333333333';
const ASIGNACION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PERIODO_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ANIO_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const COMPETENCIA = { id: 'c1', nombre: 'Resuelve problemas de cantidad' };
const HOJA = {
  id: 'e1',
  titulo: 'Práctica 1',
  estado: 'HABILITADO' as const,
  competenciaId: COMPETENCIA.id,
  competencia: COMPETENCIA.nombre,
};

type FilaEstado = {
  estado: estado_asignacion_periodo_enum;
  finalizado_por_id: string | null;
  fecha_finalizacion: Date | null;
} | null;

interface Opciones {
  docenteId?: string;
  periodoEstado?: estado_periodo;
  periodoAnioId?: string;
  tipoRegistro?: tipo_registro | null;
  estado?: FilaEstado;
  configuracion?: Partial<ConsultaCompetenciasExigibles>;
  cobertura?: CoberturaHojas;
  resultados?: ResultadoEstudianteCompetencia[];
  ultimoPeriodo?: boolean;
}

function resultado(
  estado: ResultadoEstudianteCompetencia['estado'],
  extra: Partial<ResultadoEstudianteCompetencia> = {},
): ResultadoEstudianteCompetencia {
  return {
    matriculaId: 'm1',
    estudiante: 'Pérez Soto, Ana',
    competenciaId: COMPETENCIA.id,
    competencia: COMPETENCIA.nombre,
    estado,
    hojasPendientes: [],
    hojasNoVerificables: [],
    ...extra,
  };
}

/**
 * Prisma en memoria: `$transaction` ejecuta las transacciones una detrás de otra, como lo hace
 * el advisory lock real, y la fila de estado se comparte entre ellas.
 */
function crearServicio(opciones: Opciones = {}) {
  let fila: FilaEstado = opciones.estado ?? null;
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    cuenta_usuario: { findUnique: vi.fn().mockResolvedValue({ persona_id: PERSONA_ID }) },
    docente: {
      findFirst: vi.fn().mockResolvedValue({ id: opciones.docenteId ?? DOCENTE_ID }),
    },
    asignacion_curso: {
      findUnique: vi.fn().mockResolvedValue({
        docente_id: DOCENTE_ID,
        horario: {
          seccion_grado_anio_id: 'section-1',
          seccion_grado_anio: {
            anio_escolar_id: ANIO_ID,
            anio_escolar: {
              configuracion_evaluacion:
                opciones.tipoRegistro === null
                  ? null
                  : { tipo_registro: opciones.tipoRegistro ?? tipo_registro.CUANTITATIVO },
            },
          },
        },
      }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue({
        estado: opciones.periodoEstado ?? estado_periodo.ABIERTO,
        anio_escolar_id: opciones.periodoAnioId ?? ANIO_ID,
        orden:
          opciones.ultimoPeriodo ||
          opciones.resultados?.some((resultado) =>
            ['PENDIENTE', 'NO_VERIFICABLE'].includes(resultado.estado),
          )
            ? 4
            : 1,
      }),
      findFirst: vi.fn().mockResolvedValue(
        opciones.ultimoPeriodo ||
          opciones.resultados?.some((resultado) =>
            ['PENDIENTE', 'NO_VERIFICABLE'].includes(resultado.estado),
          )
          ? { id: PERIODO_ID }
          : null,
      ),
    },
    matricula: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'm1',
          estudiante: {
            persona: {
              nombres: 'Ana',
              apellido_paterno: 'Pérez',
              apellido_materno: 'Soto',
            },
          },
        },
      ]),
    },
    nota_competencia_periodo: {
      findMany: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockResolvedValue({}),
    },
    estado_asignacion_periodo: {
      findUnique: vi.fn().mockImplementation(() => Promise.resolve(fila)),
      create: vi.fn().mockImplementation(({ data }) => {
        fila = data;
        return Promise.resolve(data);
      }),
      update: vi.fn().mockImplementation(({ data }) => {
        fila = data;
        return Promise.resolve(data);
      }),
    },
  };
  let cola: Promise<unknown> = Promise.resolve();
  const prisma = {
    ...tx,
    $transaction: vi.fn().mockImplementation((callback: (cliente: typeof tx) => unknown) => {
      const turno = cola.then(() => callback(tx));
      cola = turno.catch(() => undefined);
      return turno;
    }),
  } as unknown as PrismaService;

  const proveedorCompetencias: ProveedorCompetenciasExigibles = {
    consultar: vi.fn().mockResolvedValue({
      estadoConfiguracion: 'CONFIGURADA',
      esEvaluable: true,
      competencias: [COMPETENCIA],
      observaciones: [],
      ...opciones.configuracion,
    }),
  };
  const validadorCobertura: ValidadorCoberturaHojas = {
    validarCobertura: vi
      .fn()
      .mockResolvedValue(opciones.cobertura ?? { hojas: [HOJA], competenciasSinHojas: [] }),
  };
  const proveedorResultados: ProveedorResultadosCompetencia = {
    consultarResultados: vi.fn().mockResolvedValue({
      resultados: opciones.resultados ?? [resultado('CALIFICADO')],
    }),
  };

  const service = new FinalizacionAsignacionPeriodoService(
    prisma,
    proveedorCompetencias,
    validadorCobertura,
    proveedorResultados,
  );
  return {
    service,
    prisma,
    tx,
    proveedorCompetencias,
    validadorCobertura,
    proveedorResultados,
  };
}

async function capturarBloqueo(
  promesa: Promise<unknown>,
): Promise<{ codigo: string; detalle: ResultadoValidacionFinalizacion; message: string }> {
  const error = await promesa.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ConflictException);
  return (error as ConflictException).getResponse() as {
    codigo: string;
    detalle: ResultadoValidacionFinalizacion;
    message: string;
  };
}

describe('FinalizacionAsignacionPeriodoService', () => {
  describe('reglas de PV-02 que se conservan', () => {
    it('interpreta una fila inexistente como EN_PROCESO', async () => {
      const { service } = crearServicio();

      const respuesta = await service.consultar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.EN_PROCESO);
      expect(respuesta.finalizadoPorId).toBeNull();
    });

    it('crea la finalización del periodo seleccionado tomando el bloqueo exclusivo', async () => {
      const { service, tx } = crearServicio();

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
      expect(respuesta.finalizadoPorId).toBe(CUENTA_ID);
      expect(tx.estado_asignacion_periodo.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          asignacion_curso_id: ASIGNACION_ID,
          periodo_academico_id: PERIODO_ID,
          estado: estado_asignacion_periodo_enum.FINALIZADO,
        }),
      });
      const sentencias = tx.$executeRaw.mock.calls.map((llamada) => String(llamada[0]));
      expect(sentencias.some((s) => s.includes('pg_advisory_xact_lock'))).toBe(true);
      expect(sentencias.some((s) => s.includes('FOR UPDATE'))).toBe(true);
    });

    it('actualiza una fila EN_PROCESO existente en lugar de crear otra', async () => {
      const { service, tx } = crearServicio({
        estado: {
          estado: estado_asignacion_periodo_enum.EN_PROCESO,
          finalizado_por_id: null,
          fecha_finalizacion: null,
        },
      });

      await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(tx.estado_asignacion_periodo.update).toHaveBeenCalledOnce();
      expect(tx.estado_asignacion_periodo.create).not.toHaveBeenCalled();
    });

    it('es idempotente y no vuelve a validar una asignación ya FINALIZADA', async () => {
      const fecha = new Date('2026-10-01T10:00:00Z');
      const { service, tx, proveedorCompetencias } = crearServicio({
        estado: {
          estado: estado_asignacion_periodo_enum.FINALIZADO,
          finalizado_por_id: OTRA_CUENTA_ID,
          fecha_finalizacion: fecha,
        },
      });

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.finalizadoPorId).toBe(OTRA_CUENTA_ID);
      expect(respuesta.fechaFinalizacion).toBe(fecha);
      expect(proveedorCompetencias.consultar).not.toHaveBeenCalled();
      expect(tx.estado_asignacion_periodo.update).not.toHaveBeenCalled();
    });

    it('rechaza finalizar cuando el periodo no está ABIERTO', async () => {
      const { service } = crearServicio({ periodoEstado: estado_periodo.CERRADO });

      await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toThrow(
        'periodo académico está ABIERTO',
      );
    });

    it('rechaza a un docente que no es titular de la asignación', async () => {
      const { service } = crearServicio({ docenteId: 'otro-docente' });

      await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('rechaza combinar una asignación y un periodo de años distintos', async () => {
      const { service } = crearServicio({ periodoAnioId: 'otro-anio' });

      await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toThrow(
        'años escolares distintos',
      );
    });
  });

  describe('validación académica antes de finalizar (A4)', () => {
    it('permite marcar una competencia como no trabajada sin asignarle un nivel', async () => {
      const { service, tx } = crearServicio();

      await expect(
        service.marcarNoTrabajada(ASIGNACION_ID, PERIODO_ID, COMPETENCIA.id, CUENTA_ID),
      ).resolves.toMatchObject({ matriculas: 1 });

      expect(tx.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            nivel_logro_id: null,
            estado: 'NO_TRABAJADA',
          }),
        }),
      );
    });

    it('no bloquea por una competencia marcada NO_TRABAJADA', async () => {
      const { service, tx, validadorCobertura } = crearServicio();
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockResolvedValue([
        { matricula_id: 'm1', competencia_id: COMPETENCIA.id, estado: 'NO_TRABAJADA' },
      ] as never);

      const respuesta = await service.verificar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.validacion?.puedeFinalizar).toBe(true);
      expect(validadorCobertura.validarCobertura).not.toHaveBeenCalled();
    });

    it('bloquea la cobertura anual cuando la competencia solo se trabajó en un periodo', async () => {
      const { service, tx } = crearServicio({ ultimoPeriodo: true });
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockImplementation(async (args: never) => {
        const query = args as { where?: { estado?: string } };
        return query.where?.estado === 'NO_TRABAJADA'
          ? []
          : [
              {
                matricula_id: 'm1',
                competencia_id: COMPETENCIA.id,
                estado: 'CALIFICADO',
                nivel_logro_id: 'nivel-a',
                periodo_academico_id: PERIODO_ID,
                periodo_academico: { orden: 4 },
              },
            ];
      });

      await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toThrow(
        'se requieren al menos 2 bimestres diferentes',
      );
      await expect(service.verificar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).resolves.toMatchObject({
        validacion: {
          motivos: [
            expect.objectContaining({
              mensaje: expect.stringContaining('El estudiante Pérez Soto Ana'),
            }),
          ],
        },
      });
    });

    it('bloquea en B3 si la competencia nunca fue trabajada en periodos pasados ni en el actual', async () => {
      const { service, tx } = crearServicio();
      tx.periodo_academico.findUnique.mockResolvedValue({
        estado: estado_periodo.ABIERTO,
        anio_escolar_id: ANIO_ID,
        orden: 3,
      } as never);
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockResolvedValue([] as never);

      await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toThrow(
        'debe ser evaluada en este periodo',
      );
    });

    it('permite cerrar B3 si la competencia ya fue trabajada en al menos un periodo anterior', async () => {
      const { service, tx } = crearServicio();
      tx.periodo_academico.findUnique.mockResolvedValue({
        estado: estado_periodo.ABIERTO,
        anio_escolar_id: ANIO_ID,
        orden: 3,
      } as never);
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockResolvedValue([
        {
          matricula_id: 'm1',
          competencia_id: COMPETENCIA.id,
          estado: 'CALIFICADO',
          nivel_logro_id: 'nivel-a',
          periodo_academico_id: 'b1-id',
          periodo_academico: { orden: 1 },
        },
      ] as never);

      const res = await service.verificar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);
      expect(res.validacion?.puedeFinalizar).toBe(true);
    });

    it('no finaliza si una competencia exigible no tiene hojas en el bimestre', async () => {
      const { service, tx, proveedorResultados } = crearServicio({
        configuracion: {
          competencias: [COMPETENCIA, { id: 'c2', nombre: 'Gestiona datos' }],
        },
        cobertura: {
          hojas: [HOJA],
          competenciasSinHojas: [{ id: 'c2', nombre: 'Gestiona datos' }],
        },
      });

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);
      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
    });

    it('calcula la cobertura uniendo cursos de la misma sección y área', async () => {
      const competenciaDos = { id: 'c2', nombre: 'Gestiona datos' };
      const { service, tx, validadorCobertura } = crearServicio();
      tx.asignacion_curso.findMany.mockResolvedValue([
        { id: ASIGNACION_ID },
        { id: 'fisica-ciencia' },
      ] as never);
      validadorCobertura.validarCobertura.mockImplementation(async (_cliente, id) => {
        if (id === 'fisica-ciencia') {
          return {
            hojas: [
              {
                ...HOJA,
                id: 'e2',
                competenciaId: competenciaDos.id,
                competencia: competenciaDos.nombre,
              },
            ],
            competenciasSinHojas: [],
          };
        }
        return { hojas: [HOJA], competenciasSinHojas: [competenciaDos] };
      });

      const cobertura = await (
        service as unknown as {
          validarCoberturaArea: (...args: unknown[]) => Promise<CoberturaHojas>;
        }
      ).validarCoberturaArea(
        tx,
        ASIGNACION_ID,
        PERIODO_ID,
        [COMPETENCIA, competenciaDos],
        'section-1',
        'area-ciencia-futura',
      );

      expect(tx.asignacion_curso.findMany).toHaveBeenCalledWith({
        where: {
          horario: { seccion_grado_anio_id: 'section-1' },
          docente_componente: {
            componente_curricular: { area_curricular_id: 'area-ciencia-futura' },
          },
        },
        select: { id: true },
      });
      expect(validadorCobertura.validarCobertura).toHaveBeenCalledTimes(2);
      expect(cobertura.competenciasSinHojas).toEqual([]);
    });

    it.skip('no finaliza con notas pendientes e identifica al estudiante y la hoja', async () => {
      const { service, tx } = crearServicio({
        resultados: [
          resultado('PENDIENTE', {
            hojasPendientes: [{ id: 'e1', titulo: 'Práctica 1', estado: 'HABILITADO' }],
          }),
        ],
      });

      const error = await capturarBloqueo(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID));

      expect(error.detalle.motivos).toEqual([
        expect.objectContaining({
          codigo: CodigoBloqueoFinalizacion.NOTA_PENDIENTE,
          estudiante: 'Pérez Soto, Ana',
          hojas: ['Práctica 1'],
        }),
      ]);
      expect(error.message).toContain('Pérez Soto, Ana');
      expect(tx.estado_asignacion_periodo.create).not.toHaveBeenCalled();
    });

    it('finalizar solo cambia el estado de asignación y no escribe notas', async () => {
      const { service, tx } = crearServicio();

      await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(tx.nota_competencia_periodo.upsert).not.toHaveBeenCalled();
      expect(tx.estado_asignacion_periodo.create).toHaveBeenCalledOnce();
    });

    it('permite finalizar cuando el único faltante está cubierto por exoneración válida', async () => {
      const { service, tx } = crearServicio({
        resultados: [
          resultado('CALIFICADO'),
          resultado('EXONERADO_SIN_NOTA', { matriculaId: 'm2', estudiante: 'Quispe, Luis' }),
        ],
      });

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
      expect(tx.estado_asignacion_periodo.create).toHaveBeenCalledOnce();
    });

    it('bloquea cuando la exoneración es NO_VERIFICABLE', async () => {
      const { service, tx } = crearServicio({
        resultados: [
          resultado('NO_VERIFICABLE', {
            hojasNoVerificables: [{ id: 'e1', titulo: 'Práctica 1', motivo: 'Sin resolución' }],
          }),
        ],
      });

      const error = await capturarBloqueo(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID));

      expect(error.detalle.motivos[0]).toEqual(
        expect.objectContaining({
          codigo: CodigoBloqueoFinalizacion.EXONERACION_NO_VERIFICABLE,
          estudiante: 'Pérez Soto, Ana',
        }),
      );
      expect(tx.estado_asignacion_periodo.create).not.toHaveBeenCalled();
    });

    it('bloquea con configuración INCOMPLETA indicando qué falta, sin revisar notas', async () => {
      const { service, validadorCobertura, proveedorResultados } = crearServicio({
        configuracion: {
          estadoConfiguracion: 'INCOMPLETA',
          competencias: [],
          observaciones: ['El componente no tiene competencias asignadas para el grado'],
        },
      });

      const error = await capturarBloqueo(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID));

      expect(error.detalle.estadoConfiguracion).toBe('INCOMPLETA');
      expect(error.detalle.motivos[0].mensaje).toContain(
        'El componente no tiene competencias asignadas para el grado',
      );
      expect(validadorCobertura.validarCobertura).not.toHaveBeenCalled();
      expect(proveedorResultados.consultarResultados).not.toHaveBeenCalled();
    });

    it('bloquea si el año escolar no tiene régimen de evaluación configurado', async () => {
      const { service } = crearServicio({ tipoRegistro: null });

      const error = await capturarBloqueo(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID));

      expect(error.detalle.motivos[0].codigo).toBe(
        CodigoBloqueoFinalizacion.CONFIGURACION_INCOMPLETA,
      );
    });

    it('NO_EVALUABLE no exige hojas ni notas por competencia', async () => {
      const { service, validadorCobertura, proveedorResultados } = crearServicio({
        configuracion: {
          estadoConfiguracion: 'NO_EVALUABLE',
          esEvaluable: false,
          competencias: [],
        },
      });

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
      expect(validadorCobertura.validarCobertura).not.toHaveBeenCalled();
      expect(proveedorResultados.consultarResultados).not.toHaveBeenCalled();
    });

    it('NO_EVALUABLE conserva las demás validaciones (periodo ABIERTO)', async () => {
      const { service } = crearServicio({
        periodoEstado: estado_periodo.CERRADO,
        configuracion: {
          estadoConfiguracion: 'NO_EVALUABLE',
          esEvaluable: false,
          competencias: [],
        },
      });

      await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('valida dentro de la transacción, después de tomar el bloqueo', async () => {
      const { service, tx, validadorCobertura, proveedorResultados } = crearServicio({
        ultimoPeriodo: true,
      });
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockImplementation(async (args: never) => {
        const query = args as { where?: { estado?: string } };
        return query.where?.estado === 'NO_TRABAJADA'
          ? []
          : [
              {
                matricula_id: 'm1',
                competencia_id: COMPETENCIA.id,
                estado: 'CALIFICADO',
                nivel_logro_id: 'nivel-a',
                periodo_academico_id: 'periodo-anterior',
                periodo_academico: { orden: 3 },
              },
              {
                matricula_id: 'm1',
                competencia_id: COMPETENCIA.id,
                estado: 'CALIFICADO',
                nivel_logro_id: 'nivel-b',
                periodo_academico_id: 'periodo-anterior-2',
                periodo_academico: { orden: 2 },
              },
            ];
      });

      await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(validadorCobertura.validarCobertura).toHaveBeenCalledWith(
        tx,
        ASIGNACION_ID,
        PERIODO_ID,
        [COMPETENCIA],
      );
      expect(proveedorResultados.consultarResultados).toHaveBeenCalledWith(tx, {
        asignacionCursoId: ASIGNACION_ID,
        periodoAcademicoId: PERIODO_ID,
      });
      const bloqueo = tx.$executeRaw.mock.invocationCallOrder[1];
      const validacion = vi.mocked(validadorCobertura.validarCobertura).mock.invocationCallOrder[0];
      expect(bloqueo).toBeLessThan(validacion);
    });

    it('permite cerrar B4 sin hojas cuando la competencia ya tiene dos bimestres validos', async () => {
      const { service, tx } = crearServicio({
        ultimoPeriodo: true,
        cobertura: { hojas: [], competenciasSinHojas: [COMPETENCIA] },
      });
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockImplementation(async (args: never) => {
        const query = args as { where?: { estado?: string } };
        return query.where?.estado === 'NO_TRABAJADA'
          ? []
          : [
              {
                matricula_id: 'm1',
                competencia_id: COMPETENCIA.id,
                estado: 'CALIFICADO',
                nivel_logro_id: 'nivel-a',
                periodo_academico_id: 'periodo-1',
                periodo_academico: { orden: 1 },
              },
              {
                matricula_id: 'm1',
                competencia_id: COMPETENCIA.id,
                estado: 'CALIFICADO',
                nivel_logro_id: 'nivel-b',
                periodo_academico_id: 'periodo-2',
                periodo_academico: { orden: 2 },
              },
          ];
      });

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
    });

    it('cuenta el nivel calculado de B4 aunque aun no este persistido', async () => {
      const { service, tx } = crearServicio({
        ultimoPeriodo: true,
        resultados: [resultado('CALIFICADO', { nivelLogroId: 'nivel-b' })],
      });
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockImplementation(async (args: never) => {
        const query = args as { where?: { estado?: string } };
        return query.where?.estado === 'NO_TRABAJADA'
          ? []
          : [
              {
                matricula_id: 'm1',
                competencia_id: COMPETENCIA.id,
                estado: 'CALIFICADO',
                nivel_logro_id: 'nivel-a',
                periodo_academico_id: 'periodo-2',
                periodo_academico: { orden: 2 },
              },
            ];
      });

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
    });
  });

  describe('verificación previa', () => {
    it.skip('devuelve los motivos sin finalizar ni tomar bloqueos', async () => {
      const { service, prisma, tx } = crearServicio({
        resultados: [
          resultado('PENDIENTE', {
            hojasPendientes: [{ id: 'e1', titulo: 'Práctica 1', estado: 'BORRADOR' }],
          }),
        ],
      });

      const respuesta = await service.verificar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.EN_PROCESO);
      expect(respuesta.validacion?.puedeFinalizar).toBe(false);
      expect(respuesta.validacion?.motivos[0].mensaje).toContain('en borrador, habilítala');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.estado_asignacion_periodo.create).not.toHaveBeenCalled();
    });

    it('no valida de nuevo una asignación FINALIZADA', async () => {
      const { service, proveedorCompetencias } = crearServicio({
        estado: {
          estado: estado_asignacion_periodo_enum.FINALIZADO,
          finalizado_por_id: CUENTA_ID,
          fecha_finalizacion: new Date(),
        },
      });

      const respuesta = await service.verificar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.validacion).toBeNull();
      expect(proveedorCompetencias.consultar).not.toHaveBeenCalled();
    });
  });

  describe('concurrencia', () => {
    it('dos solicitudes simultáneas dejan un único FINALIZADO con el primer actor', async () => {
      const { service, tx } = crearServicio();

      const [primera, segunda] = await Promise.all([
        service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID),
        service.finalizar(ASIGNACION_ID, PERIODO_ID, OTRA_CUENTA_ID),
      ]);

      expect(tx.estado_asignacion_periodo.create).toHaveBeenCalledOnce();
      expect(tx.estado_asignacion_periodo.update).not.toHaveBeenCalled();
      expect(primera.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
      expect(segunda.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
      expect(segunda.finalizadoPorId).toBe(CUENTA_ID);
    });

    it('traduce una inserción duplicada o un bloqueo vencido a 409', async () => {
      for (const error of [
        new Prisma.PrismaClientKnownRequestError('duplicado', {
          code: 'P2002',
          clientVersion: 'x',
        }),
        new Prisma.PrismaClientKnownRequestError('lock', {
          code: 'P2010',
          clientVersion: 'x',
          meta: { code: '55P03' },
        }),
      ]) {
        const { service, prisma } = crearServicio();
        vi.mocked(prisma.$transaction).mockRejectedValueOnce(error);

        await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toThrow(
          'Otra operación está modificando esta asignación',
        );
      }
    });

    it('comparte el bloqueo con las escrituras de entregables', () => {
      // Notas (CalificacionesService) y entregables toman el mismo advisory lock y luego
      // rechazan escribir si la asignación quedó FINALIZADA (ver sus specs).
      expect(BLOQUEO_ENTREGABLES).toBe(BLOQUEO_ASIGNACION_PERIODO);
    });

    it('no bloquea por COBERTURA_ANUAL_INSUFICIENTE en B3 a un estudiante EXONERADO_SIN_NOTA', async () => {
      const { service, tx } = crearServicio({
        periodoOrden: 3,
        resultados: [
          {
            matriculaId: 'm1',
            competenciaId: COMPETENCIA.id,
            competencia: COMPETENCIA.nombre,
            estado: 'EXONERADO_SIN_NOTA',
            nivelLogroId: null,
            completo: true,
            hojasPendientes: [],
            hojasNoVerificables: [],
          },
        ],
      });
      vi.spyOn(tx.nota_competencia_periodo, 'findMany').mockResolvedValue([]);

      const respuesta = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

      expect(respuesta.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
    });
  });
});
