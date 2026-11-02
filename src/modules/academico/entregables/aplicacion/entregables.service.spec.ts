import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  estado_anio_escolar,
  estado_asignacion_periodo_enum,
  estado_entregable,
  estado_periodo,
} from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { EntregablesService } from './entregables.service.js';

const CUENTA_DOCENTE_ID = '11111111-1111-4111-8111-111111111111';
const CUENTA_AJENA_ID = '99999999-9999-4999-8999-999999999999';
const DOCENTE_ID = '22222222-2222-4222-8222-222222222222';
const ASIGNACION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ANIO_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OTRO_ANIO_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const PERIODO_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const ENTREGABLE_ID = '33333333-3333-4333-8333-333333333333';
const PADRE_ID = '44444444-4444-4444-8444-444444444444';
const AREA_ID = '55555555-5555-4555-8555-555555555555';
const OTRA_AREA_ID = '66666666-6666-4666-8666-666666666666';
const COMPETENCIA_ID = '77777777-7777-4777-8777-777777777777';

interface MockOpciones {
  estado?: estado_entregable;
  estadoPadre?: estado_entregable;
  padreId?: string | null;
  hijosActivosCount?: number;
  evidenciasCount?: number;
  periodoEstado?: estado_periodo;
  anioActivo?: estado_anio_escolar;
  anioAsignacionId?: string;
  existeEntregable?: boolean;
  docenteTitular?: boolean;
  finalizado?: boolean;
  mockCompetenciasExigibles?: unknown;
}

function crearServicioConMocks(opciones: MockOpciones = {}) {
  const estado = opciones.estado ?? estado_entregable.BORRADOR;
  const hijosActivosCount = opciones.hijosActivosCount ?? 0;
  const evidenciasCount = opciones.evidenciasCount ?? 0;
  const periodoEstado = opciones.periodoEstado ?? estado_periodo.ABIERTO;
  const anioActivo = opciones.anioActivo ?? estado_anio_escolar.ACTIVO;
  const anioAsignacionId = opciones.anioAsignacionId ?? ANIO_ID;
  const existeEntregable = opciones.existeEntregable ?? true;
  const docenteTitular = opciones.docenteTitular ?? true;
  const finalizado = opciones.finalizado ?? false;
  const estadoPadre = opciones.estadoPadre ?? estado_entregable.BORRADOR;

  const mockEntregableRecord = {
    id: ENTREGABLE_ID,
    titulo: 'Entregable de Prueba',
    descripcion: 'Descripción del entregable',
    fecha_limite: new Date('2026-11-01T23:59:59.000Z'),
    peso_componente: 20,
    estado,
    asignacion_curso_id: ASIGNACION_ID,
    periodo_academico_id: PERIODO_ID,
    competencia_id: null,
    entregable_padre_id: opciones.padreId ?? null,
    fecha_creacion: new Date('2026-10-01T10:00:00.000Z'),
    fecha_modificacion: new Date('2026-10-01T10:00:00.000Z'),
    fecha_eliminacion: null,
    asignacion_curso: {
      id: ASIGNACION_ID,
      docente_id: DOCENTE_ID,
      docente_componente: {
        docente_id: DOCENTE_ID,
        docente: { persona: { nombres: 'Docente', apellido_paterno: 'Prueba' } },
        componente_curricular: { area_curricular: { nombre: 'Ciencias' } },
      },
      horario: {
        seccion_grado_anio: {
          anio_escolar_id: anioAsignacionId,
        },
      },
    },
    periodo_academico: {
      id: PERIODO_ID,
      orden: 1,
      estado: periodoEstado,
      anio_escolar_id: ANIO_ID,
      fecha_inicio: new Date('2026-03-01'),
      fecha_fin: new Date('2026-05-31'),
    },
    competencia: null,
    entregable: null,
    other_entregable: hijosActivosCount > 0 ? [{ id: 'sub-1', fecha_eliminacion: null }] : [],
  };

  const mockPadreRecord = {
    id: PADRE_ID,
    titulo: 'Padre Entregable',
    descripcion: 'Descripción del padre',
    fecha_limite: null,
    peso_componente: 30,
    estado: estadoPadre,
    asignacion_curso_id: ASIGNACION_ID,
    periodo_academico_id: PERIODO_ID,
    competencia_id: null,
    entregable_padre_id: null,
    fecha_creacion: new Date('2026-10-01T10:00:00.000Z'),
    fecha_modificacion: new Date('2026-10-01T10:00:00.000Z'),
    fecha_eliminacion: null,
    asignacion_curso: mockEntregableRecord.asignacion_curso,
    periodo_academico: mockEntregableRecord.periodo_academico,
    competencia: null,
    entregable: null,
    other_entregable: [],
  };

  const mockPeriodoRecord = {
    id: PERIODO_ID,
    orden: 1,
    estado: periodoEstado,
    anio_escolar_id: ANIO_ID,
    fecha_inicio: new Date('2026-03-01'),
    fecha_fin: new Date('2026-05-31'),
    anio_escolar: {
      id: ANIO_ID,
      activo: anioActivo,
      anio: 2026,
    },
  };

  const mockAsignacionRecord = {
    id: ASIGNACION_ID,
    docente_id: DOCENTE_ID,
    docente_componente: {
      docente_id: DOCENTE_ID,
      docente: { persona: { nombres: 'Docente', apellido_paterno: 'Prueba' } },
      componente_curricular: {
        id: 'comp-1',
        area_curricular_id: AREA_ID,
        area_curricular: {
          id: AREA_ID,
          nombre: 'Ciencias',
          competencia: [
            {
              id: COMPETENCIA_ID,
              area_curricular_id: AREA_ID,
              nombre: 'Indaga mediante métodos científicos',
              descripcion: 'Descripción',
              ciclo: 'VI',
              fecha_creacion: new Date(),
              fecha_modificacion: new Date(),
              fecha_eliminacion: null,
            },
          ],
        },
      },
    },
    horario: {
      seccion_grado_anio: {
        anio_escolar_id: anioAsignacionId,
      },
    },
  };

  const mockPrisma = {
    cuenta_usuario: {
      findUnique: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (where.id === CUENTA_DOCENTE_ID) {
              return Promise.resolve({
                id: CUENTA_DOCENTE_ID,
                persona: { docente: { id: DOCENTE_ID } },
              });
            }
            if (where.id === CUENTA_AJENA_ID) {
              return Promise.resolve({
                id: CUENTA_AJENA_ID,
                persona: { docente: { id: 'docente-ajeno' } },
              });
            }
            return Promise.resolve(null);
          },
        ),
    },
    estado_asignacion_periodo: {
      findUnique: vi.fn().mockResolvedValue(
        finalizado ? { estado: estado_asignacion_periodo_enum.FINALIZADO } : null,
      ),
    },
    asignacion_curso: {
      findFirst: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (
              docenteTitular &&
              where.id === ASIGNACION_ID &&
              where.docente_componente?.docente_id === DOCENTE_ID
            ) {
              return Promise.resolve(mockAsignacionRecord);
            }
            return Promise.resolve(null);
          },
        ),
      findUnique: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (where.id === ASIGNACION_ID) {
              return Promise.resolve(mockAsignacionRecord);
            }
            return Promise.resolve(null);
          },
        ),
    },
    periodo_academico: {
      findUnique: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (where.id === PERIODO_ID) {
              return Promise.resolve(mockPeriodoRecord);
            }
            return Promise.resolve(null);
          },
        ),
    },
    competencia: {
      findFirst: vi.fn().mockImplementation(({ where }: { where: { id?: string } }) => {
        if (where.id === COMPETENCIA_ID) {
          return Promise.resolve({
            id: COMPETENCIA_ID,
            area_curricular_id: AREA_ID,
            nombre: 'Indaga mediante métodos científicos',
            descripcion: 'Descripción',
            ciclo: 'VI',
            fecha_creacion: new Date(),
            fecha_modificacion: new Date(),
            fecha_eliminacion: null,
          });
        }
        if (where.id === 'comp-otra-area') {
          return Promise.resolve({
            id: 'comp-otra-area',
            area_curricular_id: OTRA_AREA_ID,
            nombre: 'Resuelve problemas de cantidad',
            descripcion: 'Descripción',
            ciclo: 'VI',
            fecha_creacion: new Date(),
            fecha_modificacion: new Date(),
            fecha_eliminacion: null,
          });
        }
        return Promise.resolve(null);
      }),
    },
    entregable: {
      findFirst: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (where.id === ENTREGABLE_ID) {
              return Promise.resolve(existeEntregable ? mockEntregableRecord : null);
            }
            if (where.id === PADRE_ID) {
              return Promise.resolve(mockPadreRecord);
            }
            return Promise.resolve(null);
          },
        ),
      findUnique: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (where.id === ENTREGABLE_ID) {
              return Promise.resolve(existeEntregable ? mockEntregableRecord : null);
            }
            if (where.id === PADRE_ID) {
              return Promise.resolve(mockPadreRecord);
            }
            return Promise.resolve(null);
          },
        ),
      findMany: vi
        .fn()
        .mockImplementation(({ where }: { where: { entregable_padre_id?: { in?: string[] } } }) => {
          if (where.entregable_padre_id?.in) {
            return Promise.resolve(
              where.entregable_padre_id.in.includes(ENTREGABLE_ID)
                ? Array.from({ length: hijosActivosCount }, (_, i) => ({
                    ...mockEntregableRecord,
                    id: `sub-${i}`,
                    entregable_padre_id: ENTREGABLE_ID,
                    estado: estado_entregable.BORRADOR,
                  }))
                : [],
            );
          }
          return Promise.resolve([mockEntregableRecord]);
        }),
      count: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (where.entregable_padre_id === ENTREGABLE_ID) {
              return Promise.resolve(hijosActivosCount);
            }
            return Promise.resolve(0);
          },
        ),
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
        return Promise.resolve({
          ...mockEntregableRecord,
          ...data,
          id: 'nuevo-entregable-id',
        });
      }),
      update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
        return Promise.resolve({
          ...mockEntregableRecord,
          ...data,
        });
      }),
    },
    evidencia: {
      count: vi
        .fn()
        .mockImplementation(
          ({
            where,
          }: {
            where: {
              id?: string;
              entregable_padre_id?: string;
              entregable_id?: string;
              docente_componente?: { docente_id: string };
            };
          }) => {
            if (where.entregable_id === ENTREGABLE_ID) {
              return Promise.resolve(evidenciasCount);
            }
            return Promise.resolve(0);
          },
        ),
    },
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn(async (operacion: (tx: unknown) => Promise<unknown>) =>
      operacion(mockPrisma),
    ),
  };

  const service = new EntregablesService(
    mockPrisma as unknown as PrismaService,
    opciones.mockCompetenciasExigibles as never,
  );
  return { service, mockPrisma, mockEntregableRecord };
}

describe('EntregablesService - Auditoría y Contrato de Publicación (AC09)', () => {
  describe('13 comprobaciones de auditoría (incremento-3e)', () => {
    it('1. Hoja BORRADOR, docente titular, periodo abierto: update() publica a HABILITADO exitosamente', async () => {
      const { service, mockPrisma } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        periodoEstado: estado_periodo.ABIERTO,
        anioActivo: estado_anio_escolar.ACTIVO,
      });

      const resultado = await service.update(
        ENTREGABLE_ID,
        { estado: estado_entregable.HABILITADO },
        CUENTA_DOCENTE_ID,
        [Rol.DOCENTE],
      );

      expect(resultado).toBeDefined();
      expect(mockPrisma.entregable.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: ENTREGABLE_ID },
          data: expect.objectContaining({ estado: estado_entregable.HABILITADO }),
        }),
      );
    });

    it('2. Padre BORRADOR con hijo BORRADOR: PATCH HABILITADO es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 1, // Es padre con 1 hijo activo
      });

      await expect(
        service.update(ENTREGABLE_ID, { estado: estado_entregable.HABILITADO }, CUENTA_DOCENTE_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ConflictException);
    });

    it('3. Hoja BORRADOR con periodo CERRADO: PATCH HABILITADO es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        periodoEstado: estado_periodo.CERRADO,
      });

      await expect(
        service.update(ENTREGABLE_ID, { estado: estado_entregable.HABILITADO }, CUENTA_DOCENTE_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ConflictException);
    });

    it('3c. Hoja BORRADOR con periodo POR_ABRIR: PATCH HABILITADO es permitido', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        periodoEstado: estado_periodo.POR_ABRIR,
      });

      const resultado = await service.update(
        ENTREGABLE_ID,
        { estado: estado_entregable.HABILITADO },
        CUENTA_DOCENTE_ID,
        [Rol.DOCENTE],
      );
      expect(resultado).toBeDefined();
    });

    it('3b. Hoja BORRADOR con año escolar no activo: PATCH HABILITADO es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        anioActivo: estado_anio_escolar.CERRADO,
      });

      await expect(
        service.update(ENTREGABLE_ID, { estado: estado_entregable.HABILITADO }, CUENTA_DOCENTE_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ConflictException);
    });

    it('3c. Hoja BORRADOR con periodo no correspondiente al año de asignación: PATCH HABILITADO es rechazado con 409', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        anioAsignacionId: OTRO_ANIO_ID, // Diferente al ANIO_ID del periodo
      });

      await expect(
        service.update(ENTREGABLE_ID, { estado: estado_entregable.HABILITADO }, CUENTA_DOCENTE_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ConflictException);
    });

    it('4. Hoja CERRADA: PATCH HABILITADO es rechazado con 409 Conflict (no puede cambiar de estado)', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.CERRADO,
      });

      await expect(
        service.update(ENTREGABLE_ID, { estado: estado_entregable.HABILITADO }, CUENTA_DOCENTE_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ConflictException);
    });

    it('5. Hoja HABILITADA: PATCH BORRADOR es rechazado con 409 Conflict (no se puede revertir)', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.HABILITADO,
      });

      await expect(
        service.update(ENTREGABLE_ID, { estado: estado_entregable.BORRADOR }, CUENTA_DOCENTE_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ConflictException);
    });

    it('6. Hoja HABILITADA: PATCH título, descripción y fecha es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.HABILITADO,
      });

      await expect(
        service.update(
          ENTREGABLE_ID,
          {
            titulo: 'Nuevo título editado',
            descripcion: 'Nueva descripción',
            fechaLimite: '2026-11-20T23:59:59.000Z',
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('6b. Hoja HABILITADA: PATCH con alias legado en snake_case también es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.HABILITADO,
      });

      await expect(
        service.update(
          ENTREGABLE_ID,
          {
            fecha_limite: '2026-11-20T23:59:59.000Z',
            peso_componente: 50,
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('7. Hoja HABILITADA: POST crear hijo con su ID de padre es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estadoPadre: estado_entregable.HABILITADO,
      });

      await expect(
        service.create(
          {
            titulo: 'Subentregable Hijo',
            descripcion: 'Consigna del subentregable',
            pesoComponente: 50,
            asignacionCursoId: ASIGNACION_ID,
            periodoAcademicoId: PERIODO_ID,
            entregablePadreId: PADRE_ID,
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('8. Hoja HABILITADA: PATCH cambiar padre a otra raíz válida es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.HABILITADO,
      });

      await expect(
        service.update(ENTREGABLE_ID, { entregablePadreId: PADRE_ID }, CUENTA_DOCENTE_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ConflictException);
    });

    it('9. Hoja HABILITADA sin evidencias ni hijos: DELETE es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.HABILITADO,
        hijosActivosCount: 0,
        evidenciasCount: 0,
      });

      await expect(service.remove(ENTREGABLE_ID, CUENTA_DOCENTE_ID, [Rol.DOCENTE])).rejects.toThrow(
        ConflictException,
      );
    });

    it('9b. Hoja CERRADA: DELETE es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.CERRADO,
        hijosActivosCount: 0,
        evidenciasCount: 0,
      });

      await expect(service.remove(ENTREGABLE_ID, CUENTA_DOCENTE_ID, [Rol.DOCENTE])).rejects.toThrow(
        ConflictException,
      );
    });

    it('10. Docente ajeno: PATCH HABILITADO es rechazado con 403 Forbidden', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        docenteTitular: false,
      });

      await expect(
        service.update(ENTREGABLE_ID, { estado: estado_entregable.HABILITADO }, CUENTA_AJENA_ID, [
          Rol.DOCENTE,
        ]),
      ).rejects.toThrow(ForbiddenException);
    });

    it('11. ID inexistente: PATCH HABILITADO es rechazado con 404 NotFound', async () => {
      const { service } = crearServicioConMocks({
        existeEntregable: false,
      });

      await expect(
        service.update(
          '00000000-0000-0000-0000-000000000000',
          { estado: estado_entregable.HABILITADO },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('12. Nodo BORRADOR con hijos activos: DELETE es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 2,
        evidenciasCount: 0,
      });

      await expect(service.remove(ENTREGABLE_ID, CUENTA_DOCENTE_ID, [Rol.DOCENTE])).rejects.toThrow(
        ConflictException,
      );
    });

    it('13. Nodo BORRADOR con evidencias: DELETE es rechazado con 409 Conflict', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        evidenciasCount: 1,
      });

      await expect(service.remove(ENTREGABLE_ID, CUENTA_DOCENTE_ID, [Rol.DOCENTE])).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('Reglas complementarias de integridad y contrato', () => {
    it('POST create: rechaza crear directamente con estado HABILITADO (400 BadRequest)', async () => {
      const { service } = crearServicioConMocks();

      await expect(
        service.create(
          {
            titulo: 'Nuevo Entregable',
            descripcion: 'Descripción',
            pesoComponente: 10,
            asignacionCursoId: ASIGNACION_ID,
            periodoAcademicoId: PERIODO_ID,
            estado: estado_entregable.HABILITADO,
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('PATCH borrador: permite vaciar fecha_limite con { fechaLimite: null } explícito en camelCase', async () => {
      const { service, mockPrisma } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
      });

      await service.update(ENTREGABLE_ID, { fechaLimite: null }, CUENTA_DOCENTE_ID, [Rol.DOCENTE]);

      expect(mockPrisma.entregable.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: ENTREGABLE_ID },
          data: expect.objectContaining({ fecha_limite: null }),
        }),
      );
    });

    it('DELETE borrador propio sin hijos ni evidencias: borrado lógico correcto', async () => {
      const { service, mockPrisma } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        evidenciasCount: 0,
      });

      const resultado = await service.remove(ENTREGABLE_ID, CUENTA_DOCENTE_ID, [Rol.DOCENTE]);

      expect(resultado).toBeDefined();
      expect(mockPrisma.entregable.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: ENTREGABLE_ID },
          data: expect.objectContaining({
            fecha_eliminacion: expect.any(Date),
          }),
        }),
      );
    });
  });

  describe('AC-H09 y AC-H10: Asociación y consulta de competencias', () => {
    it('listarCompetenciasPorAsignacion retorna competencias del área curricular del curso', async () => {
      const { service } = crearServicioConMocks();

      const resultado = await service.listarCompetenciasPorAsignacion(ASIGNACION_ID);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].id).toBe(COMPETENCIA_ID);
      expect(resultado[0].nombre).toBe('Indaga mediante métodos científicos');
      expect(resultado[0].areaCurricularId).toBe(AREA_ID);
    });

    it('listarCompetenciasPorAsignacion lanza NotFoundException si la asignación no existe', async () => {
      const { service } = crearServicioConMocks();

      await expect(
        service.listarCompetenciasPorAsignacion('00000000-0000-0000-0000-000000000000'),
      ).rejects.toThrow(NotFoundException);
    });

    it('create permite asociar una competencia del área curricular correspondiente a una hoja', async () => {
      const { service, mockPrisma } = crearServicioConMocks();

      const resultado = await service.create(
        {
          asignacionCursoId: ASIGNACION_ID,
          periodoAcademicoId: PERIODO_ID,
          titulo: 'Laboratorio de Biología',
          descripcion: 'Informe de práctica de laboratorio',
          pesoComponente: 25,
          competenciaId: COMPETENCIA_ID,
        },
        CUENTA_DOCENTE_ID,
        [Rol.DOCENTE],
      );

      expect(resultado).toBeDefined();
      expect(mockPrisma.entregable.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            competencia_id: COMPETENCIA_ID,
          }),
        }),
      );
    });

    it('create rechaza competencia que no pertenece al área curricular del curso con BadRequestException', async () => {
      const { service } = crearServicioConMocks();

      await expect(
        service.create(
          {
            asignacionCursoId: ASIGNACION_ID,
            periodoAcademicoId: PERIODO_ID,
            titulo: 'Laboratorio de Biología',
            descripcion: 'Informe de práctica de laboratorio',
            pesoComponente: 25,
            competenciaId: 'comp-otra-area',
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('create rechaza competencia inexistente con NotFoundException', async () => {
      const { service } = crearServicioConMocks();

      await expect(
        service.create(
          {
            asignacionCursoId: ASIGNACION_ID,
            periodoAcademicoId: PERIODO_ID,
            titulo: 'Laboratorio de Biología',
            descripcion: 'Informe de práctica de laboratorio',
            pesoComponente: 25,
            competenciaId: '00000000-0000-0000-0000-000000000000',
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('update permite asociar o modificar competencia del área correspondiente a una hoja', async () => {
      const { service, mockPrisma } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
      });

      await service.update(
        ENTREGABLE_ID,
        { competenciaId: COMPETENCIA_ID },
        CUENTA_DOCENTE_ID,
        [Rol.DOCENTE],
      );

      expect(mockPrisma.entregable.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: ENTREGABLE_ID },
          data: expect.objectContaining({
            competencia: { connect: { id: COMPETENCIA_ID } },
          }),
        }),
      );
    });

    it('update rechaza vincular competencia a un nodo con hijos con ConflictException', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 1,
      });

      await expect(
        service.update(
          ENTREGABLE_ID,
          { competenciaId: COMPETENCIA_ID },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('update rechaza modificar competencia si entregable ya tiene evidencias', async () => {
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        hijosActivosCount: 0,
        evidenciasCount: 2,
      });

      await expect(
        service.update(
          ENTREGABLE_ID,
          { competenciaId: COMPETENCIA_ID },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('validarCompetencia con CompetenciasExigiblesService rechaza si estadoConfiguracion es NO_EVALUABLE', async () => {
      const mockCompetenciasExigibles = {
        consultar: vi.fn().mockResolvedValue({
          estadoConfiguracion: 'NO_EVALUABLE',
          competencias: [],
        }),
      };
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        mockCompetenciasExigibles,
      });

      await expect(
        service.create(
          {
            asignacionCursoId: ASIGNACION_ID,
            periodoAcademicoId: PERIODO_ID,
            titulo: 'Entregable',
            descripcion: 'Descripcion',
            pesoComponente: 20,
            competenciaId: COMPETENCIA_ID,
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('validarCompetencia con CompetenciasExigiblesService rechaza si estadoConfiguracion es INCOMPLETA', async () => {
      const mockCompetenciasExigibles = {
        consultar: vi.fn().mockResolvedValue({
          estadoConfiguracion: 'INCOMPLETA',
          competencias: [],
        }),
      };
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        mockCompetenciasExigibles,
      });

      await expect(
        service.create(
          {
            asignacionCursoId: ASIGNACION_ID,
            periodoAcademicoId: PERIODO_ID,
            titulo: 'Entregable',
            descripcion: 'Descripcion',
            pesoComponente: 20,
            competenciaId: COMPETENCIA_ID,
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('validarCompetencia rechaza competencia no exigible para el grado configurado', async () => {
      const mockCompetenciasExigibles = {
        consultar: vi.fn().mockResolvedValue({
          estadoConfiguracion: 'CONFIGURADA',
          competencias: [{ id: 'otra-competencia-grado', nombre: 'Comp Grado' }],
        }),
      };
      const { service } = crearServicioConMocks({
        estado: estado_entregable.BORRADOR,
        mockCompetenciasExigibles,
      });

      await expect(
        service.create(
          {
            asignacionCursoId: ASIGNACION_ID,
            periodoAcademicoId: PERIODO_ID,
            titulo: 'Entregable',
            descripcion: 'Descripcion',
            pesoComponente: 20,
            competenciaId: COMPETENCIA_ID,
          },
          CUENTA_DOCENTE_ID,
          [Rol.DOCENTE],
        ),
      ).rejects.toThrow('La competencia seleccionada no es exigible para el curso y grado asignado');
    });

    it('listarCompetenciasPorAsignacion retorna vacio cuando estadoConfiguracion es NO_EVALUABLE o INCOMPLETA', async () => {
      const mockCompetenciasExigibles = {
        consultar: vi.fn().mockResolvedValue({
          estadoConfiguracion: 'INCOMPLETA',
          competencias: [],
        }),
      };
      const { service } = crearServicioConMocks({
        mockCompetenciasExigibles,
      });

      const res = await service.listarCompetenciasPorAsignacion(ASIGNACION_ID);
      expect(res).toEqual([]);
    });

    it('listarCompetenciasPorAsignacion retorna solo competencias exigibles del grado configurado', async () => {
      const mockCompetenciasExigibles = {
        consultar: vi.fn().mockResolvedValue({
          estadoConfiguracion: 'CONFIGURADA',
          competencias: [
            {
              id: COMPETENCIA_ID,
              nombre: 'Competencia Exigible Grado',
              descripcion: 'Desc',
              areaCurricularId: AREA_ID,
              ciclo: 'VI',
            },
          ],
        }),
      };
      const { service } = crearServicioConMocks({
        mockCompetenciasExigibles,
      });

      const res = await service.listarCompetenciasPorAsignacion(ASIGNACION_ID);
      expect(res).toHaveLength(1);
      expect(res[0]?.id).toBe(COMPETENCIA_ID);
    });
  });
});

describe('EntregablesService - bloqueo por asignacion FINALIZADA', () => {
  it('rechaza crear un entregable finalizado antes de escribir', async () => {
    const { service, mockPrisma } = crearServicioConMocks({ finalizado: true });

    await expect(
      service.create(
        {
          asignacionCursoId: ASIGNACION_ID,
          periodoAcademicoId: PERIODO_ID,
          titulo: 'Nuevo entregable',
          descripcion: 'Descripcion',
          pesoComponente: 20,
        },
        CUENTA_DOCENTE_ID,
        [Rol.DOCENTE],
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(mockPrisma.entregable.create).not.toHaveBeenCalled();
  });

  it.each(['update', 'remove', 'reponderar'])('rechaza %s en un contexto finalizado', async (operacion) => {
    const { service, mockPrisma } = crearServicioConMocks({ finalizado: true });
    const promesa =
      operacion === 'update'
        ? service.update(ENTREGABLE_ID, { titulo: 'Cambio' }, CUENTA_DOCENTE_ID, [Rol.DOCENTE])
        : operacion === 'remove'
          ? service.remove(ENTREGABLE_ID, CUENTA_DOCENTE_ID, [Rol.DOCENTE])
          : service.reponderar(
              {
                asignacionCursoId: ASIGNACION_ID,
                periodoAcademicoId: PERIODO_ID,
                items: [{ id: ENTREGABLE_ID, pesoComponente: 30 }],
              },
              CUENTA_DOCENTE_ID,
              [Rol.DOCENTE],
            );

    await expect(promesa).rejects.toMatchObject({ status: 409 });
    expect(mockPrisma.entregable.update).not.toHaveBeenCalled();
  });
});
