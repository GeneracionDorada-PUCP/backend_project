import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { estado_entregable } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { CoberturaEntregablesService } from './cobertura-entregables.service.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';

describe('CoberturaEntregablesService', () => {
  const ASIGNACION_ID = '11111111-1111-4111-8111-111111111111';
  const PERIODO_ID = '22222222-2222-4222-8222-222222222222';
  const ANIO_ID = '33333333-3333-4333-8333-333333333333';
  const COMP_1_ID = '44444444-4444-4444-8444-444444444444';
  const COMP_2_ID = '55555555-5555-4555-8555-555555555555';

  let mockPrisma: {
    asignacion_curso: { findUnique: ReturnType<typeof vi.fn> };
    periodo_academico: { findUnique: ReturnType<typeof vi.fn> };
    entregable: { findMany: ReturnType<typeof vi.fn> };
  };
  let mockCompetenciasExigibles: {
    consultar: ReturnType<typeof vi.fn>;
  };
  let servicio: CoberturaEntregablesService;

  beforeEach(() => {
    mockPrisma = {
      asignacion_curso: {
        findUnique: vi.fn().mockResolvedValue({
          id: ASIGNACION_ID,
          horario: {
            seccion_grado_anio: {
              anio_escolar_id: ANIO_ID,
              grado_id: 'grado-1',
            },
          },
          docente_componente: {
            componente_curricular: {
              id: 'comp-curr-1',
              nombre: 'Matemática',
              area_curricular_id: 'area-mat',
            },
          },
        }),
      },
      periodo_academico: {
        findUnique: vi.fn().mockResolvedValue({
          id: PERIODO_ID,
          nombre: 'Bimestre I',
          anio_escolar_id: ANIO_ID,
          fecha_inicio: new Date('2026-03-01T00:00:00Z'),
          fecha_fin: new Date('2026-05-15T00:00:00Z'),
        }),
      },
      entregable: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    mockCompetenciasExigibles = {
      consultar: vi.fn().mockResolvedValue({
        asignacionCursoId: ASIGNACION_ID,
        esEvaluable: true,
        estadoConfiguracion: 'CONFIGURADA',
        competencias: [
          { id: COMP_1_ID, nombre: 'Resuelve problemas de cantidad' },
          { id: COMP_2_ID, nombre: 'Resuelve problemas de regularidad' },
        ],
        observaciones: [],
      }),
    };

    servicio = new CoberturaEntregablesService(
      mockPrisma as unknown as PrismaService,
      mockCompetenciasExigibles as unknown as CompetenciasExigiblesService,
    );
  });

  describe('Validación de contexto', () => {
    it('lanza NotFoundException si la asignación no existe', async () => {
      mockPrisma.asignacion_curso.findUnique.mockResolvedValue(null);

      await expect(
        servicio.consultarCobertura({
          asignacionCursoId: ASIGNACION_ID,
          periodoAcademicoId: PERIODO_ID,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('lanza NotFoundException si el periodo académico no existe', async () => {
      mockPrisma.periodo_academico.findUnique.mockResolvedValue(null);

      await expect(
        servicio.consultarCobertura({
          asignacionCursoId: ASIGNACION_ID,
          periodoAcademicoId: PERIODO_ID,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('lanza BadRequestException si el periodo académico no pertenece al año escolar de la asignación', async () => {
      mockPrisma.periodo_academico.findUnique.mockResolvedValue({
        id: PERIODO_ID,
        nombre: 'Bimestre I',
        anio_escolar_id: 'otro-anio-distinto',
      });

      await expect(
        servicio.consultarCobertura({
          asignacionCursoId: ASIGNACION_ID,
          periodoAcademicoId: PERIODO_ID,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Componentes NO_EVALUABLE', () => {
    it('devuelve todasLasCompetenciasCubiertas: true y sin exigencias si el componente es NO_EVALUABLE', async () => {
      mockCompetenciasExigibles.consultar.mockResolvedValue({
        asignacionCursoId: ASIGNACION_ID,
        esEvaluable: false,
        estadoConfiguracion: 'NO_EVALUABLE',
        competencias: [],
        observaciones: ['Taller extracurricular no evaluable'],
      });

      const resultado = await servicio.consultarCobertura({
        asignacionCursoId: ASIGNACION_ID,
        periodoAcademicoId: PERIODO_ID,
      });

      expect(resultado.esEvaluable).toBe(false);
      expect(resultado.estadoConfiguracion).toBe('NO_EVALUABLE');
      expect(resultado.todasLasCompetenciasCubiertas).toBe(true);
      expect(resultado.competenciasExigibles).toHaveLength(0);
      expect(resultado.competenciasCubiertas).toHaveLength(0);
      expect(resultado.competenciasFaltantes).toHaveLength(0);
      expect(resultado.totalExigibles).toBe(0);
    });
  });

  describe('Cobertura directa de competencias con fechas verificables', () => {
    it('cubre todas las competencias con hojas terminales y fechas de evaluación propias', async () => {
      const fechaHoja1 = new Date('2026-04-10T12:00:00Z');
      const fechaHoja2 = new Date('2026-04-20T12:00:00Z');

      mockPrisma.entregable.findMany.mockResolvedValue([
        {
          id: 'entregable-1',
          titulo: 'Práctica 1 de Cantidad',
          estado: estado_entregable.HABILITADO,
          peso_componente: 50,
          fecha_limite: fechaHoja1,
          entregable_padre_id: null,
          competencia_id: COMP_1_ID,
          competencia: { id: COMP_1_ID, nombre: 'Resuelve problemas de cantidad' },
        },
        {
          id: 'entregable-2',
          titulo: 'Examen de Álgebra',
          estado: estado_entregable.HABILITADO,
          peso_componente: 50,
          fecha_limite: fechaHoja2,
          entregable_padre_id: null,
          competencia_id: COMP_2_ID,
          competencia: { id: COMP_2_ID, nombre: 'Resuelve problemas de regularidad' },
        },
      ]);

      const resultado = await servicio.consultarCobertura({
        asignacionCursoId: ASIGNACION_ID,
        periodoAcademicoId: PERIODO_ID,
      });

      expect(resultado.esEvaluable).toBe(true);
      expect(resultado.estadoConfiguracion).toBe('CONFIGURADA');
      expect(resultado.todasLasCompetenciasCubiertas).toBe(true);
      expect(resultado.totalExigibles).toBe(2);
      expect(resultado.totalCubiertas).toBe(2);
      expect(resultado.totalFaltantes).toBe(0);
      expect(resultado.competenciasFaltantes).toHaveLength(0);
      expect(resultado.hojas).toHaveLength(2);

      // Verificación de fechas verificables de evaluación
      const hoja1 = resultado.hojas.find((h) => h.id === 'entregable-1');
      expect(hoja1?.fechaEvaluacion).toEqual(fechaHoja1);
      expect(hoja1?.tieneFechaVerificable).toBe(true);

      const hoja2 = resultado.hojas.find((h) => h.id === 'entregable-2');
      expect(hoja2?.fechaEvaluacion).toEqual(fechaHoja2);
      expect(hoja2?.tieneFechaVerificable).toBe(true);
    });
  });

  describe('Herencia jerárquica de competencias y fechas verificables', () => {
    it('permite que una hoja herede la competencia y la fecha límite de su entregable padre', async () => {
      const fechaPadre = new Date('2026-05-02T18:00:00Z');

      // Padre: Proyecto con competencia C1 y fecha límite
      // Hijos: Dos entregables hojas sin competencia y sin fecha propia
      mockPrisma.entregable.findMany.mockResolvedValue([
        {
          id: 'padre-1',
          titulo: 'Proyecto Integrador',
          estado: estado_entregable.HABILITADO,
          peso_componente: 100,
          fecha_limite: fechaPadre,
          entregable_padre_id: null,
          competencia_id: COMP_1_ID,
          competencia: { id: COMP_1_ID, nombre: 'Resuelve problemas de cantidad' },
        },
        {
          id: 'hoja-1',
          titulo: 'Avance 1',
          estado: estado_entregable.HABILITADO,
          peso_componente: 40,
          fecha_limite: null,
          entregable_padre_id: 'padre-1',
          competencia_id: null,
          competencia: null,
        },
        {
          id: 'hoja-2',
          titulo: 'Informe Final',
          estado: estado_entregable.HABILITADO,
          peso_componente: 60,
          fecha_limite: null,
          entregable_padre_id: 'padre-1',
          competencia_id: null,
          competencia: null,
        },
      ]);

      const resultado = await servicio.consultarCobertura({
        asignacionCursoId: ASIGNACION_ID,
        periodoAcademicoId: PERIODO_ID,
      });

      // El padre tiene hijos, por lo tanto NO es una hoja evaluable
      expect(resultado.hojas).toHaveLength(2);
      expect(resultado.hojas.map((h) => h.id)).toEqual(['hoja-1', 'hoja-2']);

      // Ambas hojas deben haber heredado la competencia C1 y la fecha verificable del padre
      for (const hoja of resultado.hojas) {
        expect(hoja.competenciaId).toBe(COMP_1_ID);
        expect(hoja.competencia).toBe('Resuelve problemas de cantidad');
        expect(hoja.fechaEvaluacion).toEqual(fechaPadre);
        expect(hoja.tieneFechaVerificable).toBe(true);
      }

      // C1 está cubierta, pero C2 falta
      expect(resultado.totalCubiertas).toBe(1);
      expect(resultado.totalFaltantes).toBe(1);
      expect(resultado.competenciasFaltantes[0].id).toBe(COMP_2_ID);
      expect(resultado.todasLasCompetenciasCubiertas).toBe(false);
    });

    it('soporta herencia multinivel (abuelo -> padre -> hoja)', async () => {
      const fechaAbuelo = new Date('2026-05-01T23:59:00Z');

      mockPrisma.entregable.findMany.mockResolvedValue([
        {
          id: 'abuelo',
          titulo: 'Unidad de Aprendizaje',
          estado: estado_entregable.HABILITADO,
          peso_componente: 100,
          fecha_limite: fechaAbuelo,
          entregable_padre_id: null,
          competencia_id: COMP_2_ID,
          competencia: { id: COMP_2_ID, nombre: 'Resuelve problemas de regularidad' },
        },
        {
          id: 'padre',
          titulo: 'Hito Intermedio',
          estado: estado_entregable.HABILITADO,
          peso_componente: 50,
          fecha_limite: null,
          entregable_padre_id: 'abuelo',
          competencia_id: null,
          competencia: null,
        },
        {
          id: 'hoja-terminal',
          titulo: 'Sub-tarea de campo',
          estado: estado_entregable.HABILITADO,
          peso_componente: 100,
          fecha_limite: null,
          entregable_padre_id: 'padre',
          competencia_id: null,
          competencia: null,
        },
      ]);

      const hojas = await servicio.obtenerHojasEvaluables(ASIGNACION_ID, PERIODO_ID);

      expect(hojas).toHaveLength(1);
      expect(hojas[0].id).toBe('hoja-terminal');
      expect(hojas[0].competenciaId).toBe(COMP_2_ID);
      expect(hojas[0].fechaEvaluacion).toEqual(fechaAbuelo);
      expect(hojas[0].tieneFechaVerificable).toBe(true);
    });

    it('establece tieneFechaVerificable: false si ni la hoja ni ningún ancestro tiene fecha límite', async () => {
      mockPrisma.entregable.findMany.mockResolvedValue([
        {
          id: 'hoja-sin-fecha',
          titulo: 'Tarea sin fecha límite configurada',
          estado: estado_entregable.HABILITADO,
          peso_componente: 10,
          fecha_limite: null,
          entregable_padre_id: null,
          competencia_id: COMP_1_ID,
          competencia: { id: COMP_1_ID, nombre: 'Resuelve problemas de cantidad' },
        },
      ]);

      const resultado = await servicio.consultarCobertura({
        asignacionCursoId: ASIGNACION_ID,
        periodoAcademicoId: PERIODO_ID,
      });

      expect(resultado.hojas).toHaveLength(1);
      expect(resultado.hojas[0].fechaEvaluacion).toBeNull();
      expect(resultado.hojas[0].tieneFechaVerificable).toBe(false);
    });

    it('ignora entregables en estado BORRADOR y no los cuenta para cubrir competencias', async () => {
      mockPrisma.entregable.findMany.mockResolvedValue([
        {
          id: 'hoja-borrador',
          titulo: 'Tarea en borrador',
          estado: estado_entregable.BORRADOR,
          peso_componente: 10,
          fecha_limite: new Date('2026-04-10T00:00:00Z'),
          entregable_padre_id: null,
          competencia_id: COMP_1_ID,
          competencia: { id: COMP_1_ID, nombre: 'Resuelve problemas de cantidad' },
        },
      ]);

      const resultado = await servicio.consultarCobertura({
        asignacionCursoId: ASIGNACION_ID,
        periodoAcademicoId: PERIODO_ID,
      });

      expect(resultado.hojas).toHaveLength(0);
      expect(resultado.totalCubiertas).toBe(0);
      expect(resultado.totalFaltantes).toBe(2);
      expect(resultado.todasLasCompetenciasCubiertas).toBe(false);
    });
  });

  describe('Aislamiento por transacción (tx)', () => {
    it('ejecuta todas las operaciones sobre el cliente transaccional provisto', async () => {
      const mockTx = {
        asignacion_curso: {
          findUnique: vi.fn().mockResolvedValue({
            id: ASIGNACION_ID,
            horario: {
              seccion_grado_anio: {
                anio_escolar_id: ANIO_ID,
                grado_id: 'grado-1',
              },
            },
            docente_componente: {
              componente_curricular: {
                id: 'comp-1',
                nombre: 'Comunicación',
                area_curricular_id: 'area-com',
              },
            },
          }),
        },
        periodo_academico: {
          findUnique: vi.fn().mockResolvedValue({
            id: PERIODO_ID,
            nombre: 'Bimestre II',
            anio_escolar_id: ANIO_ID,
          }),
        },
        entregable: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      };

      const resultado = await servicio.consultarCobertura(
        {
          asignacionCursoId: ASIGNACION_ID,
          periodoAcademicoId: PERIODO_ID,
          competenciasExigibles: [{ id: COMP_1_ID, nombre: 'Competencia 1' }],
        },
        mockTx as unknown as Prisma.TransactionClient,
      );

      expect(mockTx.asignacion_curso.findUnique).toHaveBeenCalled();
      expect(mockTx.periodo_academico.findUnique).toHaveBeenCalled();
      expect(mockTx.entregable.findMany).toHaveBeenCalled();
      expect(resultado.totalExigibles).toBe(1);
      expect(resultado.totalFaltantes).toBe(1);
    });
  });
});
