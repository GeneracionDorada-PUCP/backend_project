import { describe, expect, it, vi } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ConflictException } from '@nestjs/common';
import { DocentesService } from './docentes.service.js';
import { UpdateDocenteDto } from '../api/dto/update-docente.dto.js';
import { AsignarTutorDto } from '../../../estructura-escolar/secciones-grado-anio/api/dto/asignar-tutor.dto.js';
import { DocenteTutoriaEntity } from '../dominio/docente-tutoria.entity.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { LoggerService } from '../../../../common/logger/logger.service.js';

describe('Docentes - Asignación de Cursos y Liberación de Tutorías', () => {
  const DOCENTE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const COMP_1 = '11111111-1111-4111-8111-111111111111';
  const COMP_2 = '22222222-2222-4222-8222-222222222222';
  const SECCION_ID = '33333333-3333-4333-8333-333333333333';

  function mockDocentePrisma(docenteComponentes: any[] = []) {
    return {
      id: DOCENTE_ID,
      codigo_docente: 'DOC-001',
      fecha_ingreso: new Date(),
      activo: true,
      persona: {
        id: 'pppppppp-pppp-4ppp-8ppp-pppppppppppp',
        nombres: 'Juan',
        apellido_paterno: 'Perez',
        apellido_materno: 'Lopez',
        dni: '12345678',
      },
      docente_componente: docenteComponentes,
    };
  }

  function setupService(opciones?: {
    componentesActuales?: string[];
    asignacionesActivas?: string[];
  }) {
    const componentesActuales = opciones?.componentesActuales ?? [];
    const asignacionesActivas = opciones?.asignacionesActivas ?? [];

    const tx = {
      persona: { update: vi.fn().mockResolvedValue({}) },
      docente: { update: vi.fn().mockResolvedValue({}) },
      docente_componente: {
        findMany: vi.fn().mockResolvedValue(
          componentesActuales.map((id) => ({ componente_curricular_id: id })),
        ),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      asignacion_curso: {
        findMany: vi.fn().mockImplementation(({ where }: any) => {
          const ids: string[] = where?.componente_curricular_id?.in || [];
          const conflictivos = ids.filter((id) => asignacionesActivas.includes(id));
          return conflictivos.map((id) => ({
            id: 'asig-' + id,
            docente_componente: {
              componente_curricular: { nombre: 'Curso ' + id },
            },
          }));
        }),
      },
    };

    const prisma = {
      docente: {
        findUnique: vi.fn().mockResolvedValue(mockDocentePrisma()),
      },
      persona: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      componente_curricular: {
        findMany: vi.fn().mockImplementation(({ where }: any) => {
          const ids: string[] = where?.id?.in || [];
          return ids.map((id) => ({
            id,
            nombre: 'Curso ' + id,
            area_curricular: { vigencia: true },
          }));
        }),
      },
      $transaction: vi.fn().mockImplementation(async (cb: any) => cb(tx)),
    };

    const logger = {
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as unknown as LoggerService;

    const service = new DocentesService(prisma as unknown as PrismaService, logger);
    return { service, prisma, tx };
  }

  describe('UpdateDocenteDto - Validación de Cursos', () => {
    it('permite arreglo vacío (0 cursos seleccionados)', async () => {
      const dto = plainToInstance(UpdateDocenteDto, {
        componentesCurricularesIds: [],
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('permite un solo curso seleccionado', async () => {
      const dto = plainToInstance(UpdateDocenteDto, {
        componentesCurricularesIds: [COMP_1],
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('permite múltiples cursos seleccionados (>1)', async () => {
      const dto = plainToInstance(UpdateDocenteDto, {
        componentesCurricularesIds: [COMP_1, COMP_2],
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });
  });

  describe('DocentesService.update - Sincronización Diferencial', () => {
    it('desasocia todos los cursos cuando se envía arreglo vacío (0 cursos)', async () => {
      const { service, tx } = setupService({ componentesActuales: [COMP_1] });
      const result = await service.update(DOCENTE_ID, {
        componentesCurricularesIds: [],
      });

      expect(tx.docente_componente.deleteMany).toHaveBeenCalledWith({
        where: {
          docente_id: DOCENTE_ID,
          componente_curricular_id: { in: [COMP_1] },
        },
      });
      expect(tx.docente_componente.createMany).not.toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it('agrega cursos nuevos diferencialmente sin eliminar los existentes', async () => {
      const { service, tx } = setupService({ componentesActuales: [COMP_1] });
      const result = await service.update(DOCENTE_ID, {
        componentesCurricularesIds: [COMP_1, COMP_2],
      });

      // No debe eliminar COMP_1 porque se conserva
      expect(tx.docente_componente.deleteMany).not.toHaveBeenCalled();
      // Solo debe crear COMP_2
      expect(tx.docente_componente.createMany).toHaveBeenCalledWith({
        data: [{ docente_id: DOCENTE_ID, componente_curricular_id: COMP_2 }],
      });
      expect(result).toBeDefined();
    });

    it('lanza ConflictException si se intenta desasociar un curso con asignación de horario activa', async () => {
      const { service } = setupService({
        componentesActuales: [COMP_1, COMP_2],
        asignacionesActivas: [COMP_1],
      });

      await expect(
        service.update(DOCENTE_ID, {
          componentesCurricularesIds: [COMP_2], // Intentando quitar COMP_1 que tiene asignación activa
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  it('filtra docentes por componente habilitado y vigencia del año escolar', async () => {
    const prisma = {
      anio_escolar: { findUnique: vi.fn().mockResolvedValue({ anio: 2027 }) },
      docente: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const service = new DocentesService(
      prisma as unknown as PrismaService,
      { log: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as LoggerService,
    );

    await service.findAll({
      anioEscolarId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      componenteCurricularId: COMP_1,
    });

    expect(prisma.docente.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          docente_componente: {
            some: {
              componente_curricular_id: COMP_1,
              componente_curricular: {
                fecha_eliminacion: null,
                anio_inicio: { lte: 2027 },
                OR: [{ anio_fin: null }, { anio_fin: { gte: 2027 } }],
              },
            },
          },
        },
      }),
    );
  });

  describe('DocenteTutoriaEntity - Compatibilidad de campos de Sección', () => {
    it('expone tanto seccionId como id, y seccionNombre como nombre', () => {
      const entidad = DocenteTutoriaEntity.fromPrisma({
        id: SECCION_ID,
        nombre: 'Sección A',
        aforo: 30,
        grado: { id: 'grado-1', nombre: '1ro Secundaria' },
        anio_escolar: { id: 'anio-1', anio: 2026, activo: 'ACTIVO' },
      });

      expect(entidad.seccionId).toBe(SECCION_ID);
      expect(entidad.id).toBe(SECCION_ID);
      expect(entidad.seccionNombre).toBe('Sección A');
      expect(entidad.nombre).toBe('Sección A');
    });
  });

  describe('AsignarTutorDto - Desasignación de Tutoría', () => {
    it('acepta null para liberar tutoría sin error de validación', async () => {
      const dto = plainToInstance(AsignarTutorDto, {
        docenteId: null,
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('acepta undefined para desasignar tutoría', async () => {
      const dto = plainToInstance(AsignarTutorDto, {});
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('acepta UUID válido para asignar tutoría', async () => {
      const dto = plainToInstance(AsignarTutorDto, {
        docenteId: DOCENTE_ID,
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });
  });
});
