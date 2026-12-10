import { ConflictException } from '@nestjs/common';
import { estado_evidencia, estado_periodo, tipo_registro } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { ConsolidacionNotasService } from './consolidacion-notas.service.js';

const CUENTA = '11111111-1111-4111-8111-111111111111';
const ASIGNACION = '22222222-2222-4222-8222-222222222222';
const PERIODO = '33333333-3333-4333-8333-333333333333';
const MATRICULA = '44444444-4444-4444-8444-444444444444';

function crearServicio(estado: estado_periodo = estado_periodo.ABIERTO) {
  const padre = {
    id: 'padre',
    titulo: 'Unidad 1',
    estado: 'HABILITADO',
    peso_componente: 100,
    entregable_padre_id: null,
    competencia_id: 'competencia',
    competencia: { id: 'competencia', nombre: 'Matemática' },
    other_entregable: [{ id: 'hoja' }],
    evidencia: [],
  };
  const hoja = {
    id: 'hoja',
    titulo: 'Práctica 1',
    estado: 'HABILITADO',
    peso_componente: 100,
    entregable_padre_id: 'padre',
    competencia_id: null,
    competencia: null,
    other_entregable: [],
    evidencia: [
      {
        id: 'evidencia',
        matricula_id: MATRICULA,
        estado: estado_evidencia.CALIFICADA,
        nota_original: 16,
        nivel_logro_id: 'nivel-a',
        nivel_logro: { nombre: 'A', valor_ordinal: 3 },
      },
    ],
  };
  const base = {
    cuenta_usuario: { findUnique: vi.fn().mockResolvedValue({ persona_id: 'persona' }) },
    docente: { findFirst: vi.fn().mockResolvedValue({ id: 'docente' }) },
    asignacion_curso: {
      findUnique: vi.fn().mockResolvedValue({
        docente_id: 'docente',
        docente_componente: { componente_curricular: { area_curricular_id: 'area' } },
        horario: {
          seccion_grado_anio_id: 'seccion',
          seccion_grado_anio: { anio_escolar_id: 'anio' },
        },
      }),
      findFirst: vi.fn(),
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'asig',
          docente_componente: {
            componente_curricular: { id: 'comp', nombre: 'Biología', codigo: 'BIO' },
          },
        },
      ]),
    },
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue({
        estado,
        anio_escolar_id: 'anio',
        fecha_inicio: new Date('2026-03-01T00:00:00.000Z'),
        fecha_fin: new Date('2026-05-31T00:00:00.000Z'),
      }),
    },
    anio_escolar: {
      findUnique: vi.fn().mockResolvedValue({
        anio: 2026,
        configuracion_evaluacion: {
          tipo_registro: tipo_registro.CUANTITATIVO,
          equivalencia_nivel_logro: [
            {
              nivel_logro_id: 'nivel-c',
              valor_minimo: 0,
              valor_maximo: 10,
              nivel_logro: { nombre: 'C', valor_ordinal: 1 },
            },
            {
              nivel_logro_id: 'nivel-b',
              valor_minimo: 11,
              valor_maximo: 13,
              nivel_logro: { nombre: 'B', valor_ordinal: 2 },
            },
            {
              nivel_logro_id: 'nivel-a',
              valor_minimo: 14,
              valor_maximo: 17,
              nivel_logro: { nombre: 'A', valor_ordinal: 3 },
            },
          ],
        },
      }),
    },
    matricula: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: MATRICULA,
          estudiante: {
            persona: { nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: 'Soto' },
          },
        },
      ]),
    },
    entregable: {
      findMany: vi.fn().mockResolvedValue([padre, hoja]),
      count: vi.fn().mockResolvedValue(1),
    },
    estado_asignacion_periodo: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    nota_competencia_periodo: {
      upsert: vi.fn().mockResolvedValue({ id: 'nota-1' }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    log_auditoria: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    nivel_logro: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'nivel-c', nombre: 'C', valor_ordinal: 1 },
        { id: 'nivel-b', nombre: 'B', valor_ordinal: 2 },
        { id: 'nivel-a', nombre: 'A', valor_ordinal: 3 },
        { id: 'nivel-ad', nombre: 'AD', valor_ordinal: 4 },
      ]),
    },
    $executeRaw: vi.fn().mockResolvedValue(1),
  };
  const prisma = {
    ...base,
    $transaction: vi.fn(async (callback: (tx: typeof base) => Promise<unknown>) => callback(base)),
  };
  const competencias = {
    consultar: vi.fn().mockResolvedValue({
      estadoConfiguracion: 'CONFIGURADA',
      competencias: [{ id: 'competencia', nombre: 'Matemática' }],
      observaciones: [],
    }),
  };
  // Cobertura por lote de PV-05: por defecto, ninguna exoneración aplica.
  let cobertura: { resultado: string; motivo: string } = {
    resultado: 'NO_APLICA',
    motivo: 'No existe una autorización vigente aplicable',
  };
  const exoneraciones = {
    verificarCoberturasPorLote: vi.fn(
      async (_cliente: unknown, consulta: { matriculaIds: string[]; hojas: { id: string }[] }) =>
        new Map(
          consulta.matriculaIds.flatMap((matricula) =>
            consulta.hojas.map((item) => [`${matricula}:${item.id}`, cobertura] as const),
          ),
        ),
    ),
  };
  const fijarCobertura = (resultado: string, motivo = 'motivo PV-05') => {
    cobertura = { resultado, motivo };
  };
  return {
    servicio: new ConsolidacionNotasService(
      prisma as unknown as PrismaService,
      competencias as never,
      exoneraciones as never,
    ),
    prisma,
    base,
    competencias,
    exoneraciones,
    fijarCobertura,
  };
}

describe('ConsolidacionNotasService', () => {
  it('confirma únicamente la asignación y el periodo guardados', async () => {
    const { servicio, base } = crearServicio();
    await servicio.guardar(ASIGNACION, PERIODO, CUENTA);
    expect(base.log_auditoria.create).toHaveBeenCalledWith({
      data: {
        cuenta_usuario_id: CUENTA,
        accion: 'CONFIRMAR_CONSOLIDACION_CURSO',
        entidad_afectada: 'asignacion_curso',
        entidad_id: ASIGNACION,
        datos_despues: { periodoAcademicoId: PERIODO },
        resultado: 'EXITO',
      },
    });
  });

  it('recupera la confirmación propia al recargar sin heredar la de otro curso', async () => {
    const { servicio, base } = crearServicio();
    vi.spyOn(
      servicio as unknown as { leerPersistidos: () => Promise<{ completo: boolean }> },
      'leerPersistidos',
    ).mockResolvedValue({ completo: true });
    base.log_auditoria.findFirst.mockImplementation(
      async ({ where }: { where: { entidad_id: string } }) =>
        where.entidad_id === ASIGNACION ? { id: 'confirmacion' } : null,
    );
    expect((await servicio.consultar(ASIGNACION, PERIODO, CUENTA)).consolidacionConfirmada).toBe(true);
    expect((await servicio.consultar('otro-curso', PERIODO, CUENTA)).consolidacionConfirmada).toBe(false);
  });

  it('previsualizar informa consolidacionConfirmada=true cuando ya fue sellada', async () => {
    const { servicio, base } = crearServicio();
    base.log_auditoria.findFirst.mockResolvedValueOnce({ id: 'confirmacion' });
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.consolidacionConfirmada).toBe(true);
  });

  it('guardar con confirmarCierre=false guarda validaciones sin sellar el curso', async () => {
    const { servicio, base } = crearServicio();
    const respuesta = await servicio.guardar(ASIGNACION, PERIODO, CUENTA, [], false);
    expect(respuesta.consolidacionConfirmada).toBe(false);
    expect(base.log_auditoria.create).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accion: 'CONFIRMAR_CONSOLIDACION_CURSO' }),
      }),
    );
  });

  it('rechaza volver a guardar cuando la consolidación del curso ya fue confirmada', async () => {
    const { servicio, base } = crearServicio();
    base.log_auditoria.findFirst.mockResolvedValueOnce({ id: 'confirmacion-previa' });
    await expect(servicio.guardar(ASIGNACION, PERIODO, CUENTA)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(base.nota_competencia_periodo.upsert).not.toHaveBeenCalled();
  });
  it('hereda la competencia del padre y no cuenta el padre como evidencia adicional', async () => {
    const { servicio } = crearServicio();
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados).toHaveLength(1);
    expect(respuesta.resultados[0]).toMatchObject({
      matriculaId: MATRICULA,
      competenciaId: 'competencia',
      entregablesAplicables: 1,
      promedioExacto: '16',
      nivelLogro: { nombre: 'A' },
    });
  });

  it('rechaza guardar cuando el periodo no está abierto', async () => {
    const { servicio, prisma } = crearServicio(estado_periodo.CERRADO);
    await expect(servicio.guardar(ASIGNACION, PERIODO, CUENTA)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('persiste mediante upsert y no crea duplicados al repetir la operación', async () => {
    const { servicio, base } = crearServicio();
    await servicio.guardar(ASIGNACION, PERIODO, CUENTA);
    await servicio.guardar(ASIGNACION, PERIODO, CUENTA);
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledTimes(2);
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          matricula_id_competencia_id_periodo_academico_id: {
            matricula_id: MATRICULA,
            competencia_id: 'competencia',
            periodo_academico_id: PERIODO,
          },
        },
      }),
    );
  });

  it('permite consultar con ausencia de fila de finalización, que equivale a EN_PROCESO', async () => {
    const { servicio, base } = crearServicio();
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(base.estado_asignacion_periodo.findUnique).not.toHaveBeenCalled();
    expect(respuesta.resultados[0].estado).toBe('CALIFICADO');
  });

  it('mantiene la consolidaciÃ³n editable despuÃ©s del cierre de contenidos del curso', async () => {
    const { servicio, base } = crearServicio();
    base.estado_asignacion_periodo.findUnique.mockResolvedValue({ estado: 'FINALIZADO' });

    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);

    expect(respuesta.origen).toBe('CALCULADO');
    expect(base.entregable.findMany).toHaveBeenCalled();
  });

  it('considera todos los cursos del area aunque alguno no tenga entregables en el periodo actual', async () => {
    const { servicio, base } = crearServicio();
    base.asignacion_curso.findMany.mockResolvedValue([
      {
        id: 'asig',
        docente_componente: {
          componente_curricular: { id: 'comp', nombre: 'Biologia', codigo: 'BIO' },
        },
      },
      {
        id: 'asig-sin-hojas',
        docente_componente: {
          componente_curricular: { id: 'comp-otro', nombre: 'Quimica', codigo: 'QUI' },
        },
      },
    ]);
    base.estado_asignacion_periodo.findMany.mockResolvedValue([
      { asignacion_curso_id: 'asig', estado: 'FINALIZADO' },
      { asignacion_curso_id: 'asig-sin-hojas', estado: 'FINALIZADO' },
    ]);

    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);

    expect(respuesta.cursosArea).toHaveLength(2);
    expect(respuesta.contenidoAreaCompleto).toBe(true);
  });

  it('marca como no trabajada una competencia exigible sin hojas evaluables', async () => {
    const { servicio, base, competencias } = crearServicio();
    base.entregable.findMany.mockResolvedValue([]);
    competencias.consultar.mockResolvedValue({
      estadoConfiguracion: 'CONFIGURADA',
      competencias: [{ id: 'competencia', nombre: 'Matemática' }],
      observaciones: [],
    });
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados[0]).toMatchObject({
      estado: 'NO_TRABAJADA',
      faltantes: [],
    });
    expect(respuesta.completo).toBe(true);
  });

  it('no exige confirmacion oficial cuando el curso no aporta competencias en el periodo', async () => {
    const { servicio, base } = crearServicio();
    base.entregable.count.mockResolvedValue(0);

    const respuesta = await servicio.consultarPersistidos(base as never, ASIGNACION, PERIODO);

    expect(respuesta.sinCompetenciasEvaluables).toBe(true);
    expect(respuesta.completo).toBe(true);
  });

  it('excluye una evidencia con exoneración autorizada y guarda SIN_NOTA si todas aplican', async () => {
    const { servicio, base, fijarCobertura } = crearServicio();
    fijarCobertura('APLICA');
    const respuesta = await servicio.guardar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados[0].estado).toBe('EXONERADO_SIN_NOTA');
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ nivel_logro_id: null }) }),
    );
  });

  it('no consolida definitivamente una evidencia con exoneración no verificable', async () => {
    const { servicio, fijarCobertura } = crearServicio();
    fijarCobertura('NO_VERIFICABLE', 'La autorización es parcial y falta fecha de evaluación');
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados[0].estado).toBe('NO_VERIFICABLE');
    expect(respuesta.resultados[0].nivelLogro).toBeNull();
    expect(respuesta.resultados[0].hojasNoVerificables).toEqual([
      {
        id: 'hoja',
        titulo: 'Práctica 1',
        motivo: 'La autorización es parcial y falta fecha de evaluación',
      },
    ]);
  });

  it('mantiene resultados independientes para los cuatro bimestres', async () => {
    const { servicio, base } = crearServicio();
    const periodos = [
      '33333333-3333-4333-8333-333333333331',
      '33333333-3333-4333-8333-333333333332',
      '33333333-3333-4333-8333-333333333333',
      '33333333-3333-4333-8333-333333333334',
    ];
    for (const periodo of periodos) {
      await servicio.guardar(ASIGNACION, periodo, CUENTA);
    }
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledTimes(4);
    expect(
      base.nota_competencia_periodo.upsert.mock.calls.map(
        (llamada) =>
          llamada[0].where.matricula_id_competencia_id_periodo_academico_id.periodo_academico_id,
      ),
    ).toEqual(periodos);
  });

  it('la nota de una hoja con varias competencias aporta a cada una por separado', async () => {
    const { servicio, base, competencias, exoneraciones } = crearServicio();
    competencias.consultar.mockResolvedValue({
      estadoConfiguracion: 'CONFIGURADA',
      competencias: [
        { id: 'indaga', nombre: 'Indaga' },
        { id: 'explica', nombre: 'Explica' },
      ],
      observaciones: [],
    });
    const hoja = (id: string, nota: number, ids: string[]) => ({
      id,
      titulo: id,
      estado: 'HABILITADO',
      peso_componente: 1,
      entregable_padre_id: null,
      competencia_id: ids[0],
      competencia: { id: ids[0], nombre: ids[0] },
      entregable_competencia: ids
        .slice(1)
        .map((competencia) => ({ competencia: { id: competencia, nombre: competencia } })),
      other_entregable: [],
      evidencia: [
        {
          id: `ev-${id}`,
          matricula_id: MATRICULA,
          estado: estado_evidencia.CALIFICADA,
          nota_original: nota,
          nivel_logro_id: null,
          nivel_logro: null,
        },
      ],
    });
    base.entregable.findMany.mockResolvedValue([
      hoja('practica', 16, ['indaga', 'explica']),
      hoja('examen', 12, ['explica']),
    ]);

    const { resultados } = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);

    expect(resultados.map((r) => [r.competenciaId, r.promedioMostrado])).toEqual([
      ['indaga', '16'],
      ['explica', '14'],
    ]);
    // Cada par hoja-competencia consulta su propia exoneración
    expect(
      exoneraciones.verificarCoberturasPorLote.mock.calls[0][1].hojas.map(
        (item) => (item as { clave?: string }).clave,
      ),
    ).toEqual(['practica:indaga', 'practica:explica', 'examen']);
  });

  it('consulta la cobertura por lote con la competencia heredada y los ancestros de la hoja', async () => {
    const { servicio, exoneraciones } = crearServicio();
    await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(exoneraciones.verificarCoberturasPorLote).toHaveBeenCalledOnce();
    expect(exoneraciones.verificarCoberturasPorLote.mock.calls[0][1]).toMatchObject({
      areaCurricularId: 'area',
      matriculaIds: [MATRICULA],
      hojas: [{ id: 'hoja', competenciasIds: ['competencia'], ancestroIds: ['padre'] }],
    });
  });

  it('identifica estudiante y hoja pendiente sin inventar una nota', async () => {
    const { servicio, base } = crearServicio();
    base.entregable.findMany.mockResolvedValue([
      {
        id: 'hoja',
        titulo: 'Práctica 1',
        estado: 'HABILITADO',
        entregable_padre_id: null,
        competencia_id: 'competencia',
        competencia: { id: 'competencia', nombre: 'Matemática' },
        other_entregable: [],
        // CALIFICADA sin nota no cuenta como calificada.
        evidencia: [
          {
            id: 'evidencia',
            matricula_id: MATRICULA,
            estado: estado_evidencia.CALIFICADA,
            nota_original: null,
            nivel_logro_id: null,
            nivel_logro: null,
          },
        ],
      },
    ]);
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados[0]).toMatchObject({
      estudiante: 'Pérez Soto, Ana',
      estado: 'PENDIENTE',
      promedioExacto: null,
      nivelLogro: null,
      hojasPendientes: [{ id: 'hoja', titulo: 'Práctica 1', estado: 'HABILITADO' }],
    });
  });

  it('ignora hojas en BORRADOR al consolidar resultados', async () => {
    const { servicio, base } = crearServicio();
    base.entregable.findMany.mockResolvedValue([
      {
        id: 'hoja-borrador',
        titulo: 'Borrador sin publicar',
        estado: 'BORRADOR',
        entregable_padre_id: null,
        competencia_id: 'competencia',
        competencia: { id: 'competencia', nombre: 'Matemática' },
        other_entregable: [],
        evidencia: [],
      },
    ]);
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    // Como no hay hojas publicadas con evidencia, no hay hojas evaluables aplicadas
    expect(respuesta.resultados[0]?.hojasPendientes).toHaveLength(0);
  });

  describe('contrato oficial para A4 y A5', () => {
    it('calcula sin validar la cuenta cuando la asignación está EN_PROCESO', async () => {
      const { servicio, base } = crearServicio();
      const respuesta = await servicio.consultarResultadosOficiales(
        base as never,
        ASIGNACION,
        PERIODO,
      );
      expect(base.cuenta_usuario.findUnique).not.toHaveBeenCalled();
      expect(respuesta.origen).toBe('CALCULADO');
      expect(respuesta.resultados[0]).toMatchObject({
        estado: 'CALIFICADO',
        estudiante: 'Pérez Soto, Ana',
      });
    });

    it('lee lo persistido cuando la asignación está FINALIZADA', async () => {
      const { servicio, base } = crearServicio(estado_periodo.CERRADO);
      base.estado_asignacion_periodo.findUnique.mockResolvedValue({ estado: 'FINALIZADO' });
      base.nota_competencia_periodo.findMany.mockResolvedValue([
        {
          matricula_id: MATRICULA,
          competencia_id: 'competencia',
          estado: 'EXONERADO_SIN_NOTA',
          valor_numerico: null,
          promedio_ordinal: null,
          nivel_logro_id: null,
          nivel_logro: null,
          competencia: { nombre: 'Matemática' },
        },
      ]);
      const respuesta = await servicio.consultarResultadosOficiales(
        base as never,
        ASIGNACION,
        PERIODO,
      );
      expect(respuesta.origen).toBe('PERSISTIDO');
      expect(respuesta.resultados[0]).toMatchObject({
        estado: 'EXONERADO_SIN_NOTA',
        promedioExacto: null,
      });
      expect(base.entregable.findMany).not.toHaveBeenCalled();
    });

    it('persiste exactamente lo calculado y rechaza persistir una lectura ya oficial', async () => {
      const { servicio, base } = crearServicio();
      const calculado = await servicio.consultarResultadosOficiales(
        base as never,
        ASIGNACION,
        PERIODO,
      );
      await expect(servicio.persistirResultadosOficiales(base as never, calculado)).resolves.toBe(
        1,
      );
      expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ estado: 'CALIFICADO', nivel_logro_id: 'nivel-a' }),
        }),
      );
      await expect(
        servicio.persistirResultadosOficiales(base as never, {
          ...calculado,
          origen: 'PERSISTIDO',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('degrada un CALIFICADO sin nivel a PENDIENTE para evitar un resultado oficial inválido', async () => {
      const { servicio, base } = crearServicio();
      const calculado = await servicio.consultarResultadosOficiales(
        base as never,
        ASIGNACION,
        PERIODO,
      );
      const resultadoSinNivel = {
        ...calculado,
        resultados: calculado.resultados.map((resultado) => ({
          ...resultado,
          estado: 'CALIFICADO' as const,
          nivelLogro: null,
          completo: false,
        })),
      };
      base.nota_competencia_periodo.upsert.mockClear();

      await servicio.persistirResultadosOficiales(base as never, resultadoSinNivel as never);

      expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            estado: 'PENDIENTE',
            nivel_logro_id: null,
          }),
          update: expect.objectContaining({
            estado: 'PENDIENTE',
            nivel_logro_id: null,
          }),
        }),
      );
    });
  });

  describe('AC-H11: Persistencia de validaciones manuales de docentes', () => {
    it('G0 - H11: persiste validación manual docente (cambio a AD con observación) y registra auditoría', async () => {
      const { servicio, base } = crearServicio();
      base.nota_competencia_periodo.upsert.mockResolvedValue({ id: 'nota-uuid-1' });

      const respuesta = await servicio.guardar(ASIGNACION, PERIODO, CUENTA, [
        {
          matriculaId: MATRICULA,
          competenciaId: 'competencia',
          nivel: 'AD',
          observacion: 'Demostró dominio superior en la sustentación oral',
        },
      ]);

      // Verifica que el resultado devuelto refleja el nivel manual y auditoría
      expect(respuesta.resultados[0]).toMatchObject({
        matriculaId: MATRICULA,
        competenciaId: 'competencia',
        nivelLogro: { nombre: 'AD' },
        esValidacionManual: true,
        observacion: 'Demostró dominio superior en la sustentación oral',
      });

      // Verifica que se hizo el upsert con el nivel seleccionado en la BD
      expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            matricula_id_competencia_id_periodo_academico_id: {
              matricula_id: MATRICULA,
              competencia_id: 'competencia',
              periodo_academico_id: PERIODO,
            },
          },
          create: expect.objectContaining({
            nivel_logro_id: 'nivel-ad',
            estado: 'CALIFICADO',
          }),
          update: expect.objectContaining({
            nivel_logro_id: 'nivel-ad',
            estado: 'CALIFICADO',
          }),
        }),
      );

      // Verifica que se registró la auditoría requerida por G0
      expect(base.log_auditoria.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          cuenta_usuario_id: CUENTA,
          accion: 'VALIDAR_NOTA_COMPETENCIA',
          entidad_afectada: 'nota_competencia_periodo',
          entidad_id: 'nota-uuid-1',
          datos_despues: expect.objectContaining({
            nivelValidado: 'AD',
            observacion: 'Demostró dominio superior en la sustentación oral',
            matriculaId: MATRICULA,
            competenciaId: 'competencia',
          }),
          resultado: 'EXITO',
        }),
      });
    });

    it('no reatribuye una validación manual sin cambios al docente que vuelve a guardar', async () => {
      const { servicio, base } = crearServicio();
      base.nota_competencia_periodo.findMany.mockResolvedValue([
        {
          id: 'nota-uuid-1',
          matricula_id: MATRICULA,
          competencia_id: 'competencia',
          periodo_academico_id: PERIODO,
          nivel_logro_id: 'nivel-ad',
          nivel_logro: { id: 'nivel-ad', nombre: 'AD', valor_ordinal: 4 },
          estado: 'CALIFICADO',
          valor_numerico: 18,
          promedio_ordinal: null,
          competencia: { id: 'competencia', nombre: 'Matemática' },
        },
      ]);
      base.log_auditoria.findMany.mockResolvedValue([
        {
          id: 'audit-1',
          entidad_id: 'nota-uuid-1',
          accion: 'VALIDAR_NOTA_COMPETENCIA',
          fecha_hora: new Date('2026-11-12T10:00:00Z'),
          datos_despues: {
            nivelValidado: 'AD',
            observacion: 'Validación original',
          },
          cuenta_usuario: {
            persona: { nombres: 'Docente', apellido_paterno: 'Original', apellido_materno: '' },
          },
        },
      ]);

      await servicio.guardar(ASIGNACION, PERIODO, CUENTA, [
        {
          matriculaId: MATRICULA,
          competenciaId: 'competencia',
          nivel: 'AD',
          observacion: 'Validación original',
        },
      ]);

      expect(
        base.log_auditoria.create.mock.calls.filter(
          ([llamada]) => llamada.data.accion === 'VALIDAR_NOTA_COMPETENCIA',
        ),
      ).toHaveLength(0);
    });

    it('P0-01 / Paso 1: la validación manual sobrevive al reload (previsualizar) y separa la sugerencia', async () => {
      const { servicio, base } = crearServicio();
      // Simular que ya existe una nota persistida en BD con nivel AD
      base.nota_competencia_periodo.findMany.mockResolvedValue([
        {
          id: 'nota-uuid-1',
          matricula_id: MATRICULA,
          competencia_id: 'competencia',
          periodo_academico_id: PERIODO,
          nivel_logro_id: 'nivel-ad',
          nivel_logro: { id: 'nivel-ad', nombre: 'AD', valor_ordinal: 4 },
          estado: 'CALIFICADO',
          promedio_ordinal: 3,
        },
      ]);
      // Simular que existe registro de auditoría con la observación
      base.log_auditoria.findMany.mockResolvedValue([
        {
          id: 'audit-1',
          entidad_id: 'nota-uuid-1',
          accion: 'VALIDAR_NOTA_COMPETENCIA',
          fecha_hora: new Date('2026-11-12T10:00:00Z'),
          datos_despues: {
            observacion: 'Justificación del docente',
            nivelValidado: 'AD',
          },
          cuenta_usuario: {
            persona: { nombres: 'Carlos', apellido_paterno: 'Docente', apellido_materno: 'Titular' },
          },
        },
      ]);

      const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);

      expect(respuesta.resultados).toHaveLength(1);
      const res = respuesta.resultados[0];
      // El nivel oficial es el validado por el docente (AD)
      expect(res.nivelLogro?.nombre).toBe('AD');
      // La sugerencia matemática calculada desde la hoja (A) se mantiene separada
      expect(res.nivelLogroSugerido?.nombre).toBe('A');
      expect(res.esValidacionManual).toBe(true);
      expect(res.observacion).toBe('Justificación del docente');
      expect(res.docenteValidador).toBe('Docente Titular, Carlos');
    });

    it('G1 - H25: consultarResultadosOficiales respeta el nivel validado y no lo sobrescribe con el cálculo de evidencia', async () => {
      const { servicio, base } = crearServicio();
      base.nota_competencia_periodo.findMany.mockResolvedValue([
        {
          id: 'nota-uuid-1',
          matricula_id: MATRICULA,
          competencia_id: 'competencia',
          periodo_academico_id: PERIODO,
          nivel_logro_id: 'nivel-ad',
          nivel_logro: { id: 'nivel-ad', nombre: 'AD', valor_ordinal: 4 },
          estado: 'CALIFICADO',
        },
      ]);

      const oficial = await servicio.consultarResultadosOficiales(
        base as never,
        ASIGNACION,
        PERIODO,
      );

      expect(oficial.resultados[0].nivelLogro?.nombre).toBe('AD');

      // Al persistir resultados oficiales en la finalización de H25, debe persistir AD
      await servicio.persistirResultadosOficiales(base as never, oficial);
      expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ nivel_logro_id: 'nivel-ad' }),
          update: expect.objectContaining({ nivel_logro_id: 'nivel-ad' }),
        }),
      );
    });

    it('P0-06: permite que un docente colega de la misma área y sección valide la competencia dejando constancia en auditoría', async () => {
      const { servicio, base } = crearServicio();
      base.cuenta_usuario.findUnique.mockResolvedValue({ persona_id: 'persona-colega' });
      base.docente.findFirst.mockResolvedValue({ id: 'docente-colega' });
      base.asignacion_curso.findFirst.mockResolvedValue({ id: 'asig-colega' });

      base.nivel_logro.findMany.mockResolvedValue([
        { id: 'nivel-a', nombre: 'A', valor_ordinal: 3 },
      ]);
      base.nota_competencia_periodo.upsert.mockResolvedValue({ id: 'nota-1' });

      await servicio.guardar(ASIGNACION, PERIODO, 'cuenta-colega', [
        {
          matriculaId: MATRICULA,
          competenciaId: 'competencia',
          nivel: 'A',
          observacion: 'Acordado en reunión colegiada de área',
        },
      ]);

      expect(base.nota_competencia_periodo.upsert).toHaveBeenCalled();
      expect(base.log_auditoria.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cuenta_usuario_id: 'cuenta-colega',
            accion: 'VALIDAR_NOTA_COMPETENCIA',
          }),
        }),
      );
    });

    it('bloquea como PENDIENTE cuando hay empate bimodal sin resolver en evidencias y se desbloquea al validar', async () => {
      const { servicio, base } = crearServicio();
      base.entregable.findMany.mockResolvedValue([
        {
          id: 'hoja-1',
          titulo: 'Hoja 1',
          estado: 'HABILITADO',
          peso_componente: 1,
          entregable_padre_id: null,
          competencia_id: 'competencia',
          competencia: { id: 'competencia', nombre: 'Competencia' },
          other_entregable: [],
          evidencia: [
            {
              id: 'ev-1',
              matricula_id: MATRICULA,
              estado: estado_evidencia.CALIFICADA,
              nota_original: 16,
              nivel_logro_id: 'nivel-a',
              nivel_logro: { nombre: 'A', valor_ordinal: 3 },
            },
          ],
        },
        {
          id: 'hoja-2',
          titulo: 'Hoja 2',
          estado: 'HABILITADO',
          peso_componente: 1,
          entregable_padre_id: null,
          competencia_id: 'competencia',
          competencia: { id: 'competencia', nombre: 'Competencia' },
          other_entregable: [],
          evidencia: [
            {
              id: 'ev-2',
              matricula_id: MATRICULA,
              estado: estado_evidencia.CALIFICADA,
              nota_original: 8,
              nivel_logro_id: 'nivel-c',
              nivel_logro: { nombre: 'C', valor_ordinal: 1 },
            },
          ],
        },
      ]);

      base.nota_competencia_periodo.findMany.mockResolvedValue([]);

      const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
      expect(respuesta.resultados[0].estado).toBe('CALIFICADO');
      expect(respuesta.resultados[0].faltantes).toContain('EMPATE_SIN_RESOLVER');
      expect(respuesta.completo).toBe(false);

      base.nota_competencia_periodo.findMany.mockResolvedValue([
        {
          id: 'nota-1',
          matricula_id: MATRICULA,
          competencia_id: 'competencia',
          periodo_academico_id: PERIODO,
          nivel_logro_id: 'nivel-a',
          nivel_logro: { id: 'nivel-a', nombre: 'A', valor_ordinal: 3 },
          estado: 'CALIFICADO',
        },
      ]);

      const respuestaResuelta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
      expect(respuestaResuelta.resultados[0].estado).toBe('CALIFICADO');
      expect(respuestaResuelta.resultados[0].nivelLogro?.nombre).toBe('A');
      expect(respuestaResuelta.completo).toBe(true);
    });
  });
});
