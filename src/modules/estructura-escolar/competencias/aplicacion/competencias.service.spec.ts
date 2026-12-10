import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { CompetenciasService } from './competencias.service.js';

describe('CompetenciasService sincronización con componente_grado_competencia', () => {
  const AREA_ID = '11111111-1111-4111-8111-111111111111';
  const COMP_ID = '22222222-2222-4222-8222-222222222222';
  const CURSO_ID = '33333333-3333-4333-8333-333333333333';

  function crearServicio() {
    const prisma = {
      area_curricular: {
        findFirst: vi.fn().mockResolvedValue({ id: AREA_ID, nombre: 'Educación Física' }),
      },
      competencia: {
        create: vi.fn().mockResolvedValue({
          id: COMP_ID,
          area_curricular_id: AREA_ID,
          nombre: 'Asume una vida saludable',
          descripcion: null,
          ciclo: '4to de Secundaria',
          fecha_creacion: new Date(),
          fecha_modificacion: new Date(),
          fecha_eliminacion: null,
          area_curricular: { id: AREA_ID, nombre: 'Educación Física' },
        }),
        findFirst: vi.fn().mockResolvedValue({
          id: COMP_ID,
          area_curricular_id: AREA_ID,
          nombre: 'Asume una vida saludable',
          ciclo: '4to de Secundaria',
        }),
        update: vi.fn().mockResolvedValue({
          id: COMP_ID,
          area_curricular_id: AREA_ID,
          nombre: 'Asume una vida saludable',
          descripcion: null,
          ciclo: 'Todos los grados',
          fecha_creacion: new Date(),
          fecha_modificacion: new Date(),
          fecha_eliminacion: null,
          area_curricular: { id: AREA_ID, nombre: 'Educación Física' },
        }),
      },
      componente_grado: {
        findMany: vi.fn().mockResolvedValue([
          {
            componente_curricular_id: CURSO_ID,
            grado_id: 'g4',
            grado: { nombre: '4to de Secundaria', edad_inferior: 14 },
          },
          {
            componente_curricular_id: CURSO_ID,
            grado_id: 'g5',
            grado: { nombre: '5to de Secundaria', edad_inferior: 15 },
          },
        ]),
      },
      componente_grado_competencia: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    return {
      service: new CompetenciasService(prisma as unknown as PrismaService),
      prisma,
    };
  }

  it('al crear una competencia específica de 4to solo la asocia a 4to de Secundaria', async () => {
    const { service, prisma } = crearServicio();
    await service.create({
      areaCurricularId: AREA_ID,
      nombre: 'Asume una vida saludable',
      ciclo: '4to de Secundaria',
    });

    expect(prisma.componente_grado_competencia.createMany).toHaveBeenCalledWith({
      data: [
        {
          componente_curricular_id: CURSO_ID,
          grado_id: 'g4',
          competencia_id: COMP_ID,
          ciclo_aplicable: '4to de Secundaria',
        },
      ],
      skipDuplicates: true,
    });
  });

  it('al actualizar el ciclo a Todos los grados resincroniza para 4to y 5to', async () => {
    const { service, prisma } = crearServicio();
    await service.update(COMP_ID, { ciclo: 'Todos los grados' });

    expect(prisma.componente_grado_competencia.deleteMany).toHaveBeenCalledWith({
      where: { competencia_id: COMP_ID },
    });
    expect(prisma.componente_grado_competencia.createMany).toHaveBeenCalledWith({
      data: [
        {
          componente_curricular_id: CURSO_ID,
          grado_id: 'g4',
          competencia_id: COMP_ID,
          ciclo_aplicable: 'Todos los grados',
        },
        {
          componente_curricular_id: CURSO_ID,
          grado_id: 'g5',
          competencia_id: COMP_ID,
          ciclo_aplicable: 'Todos los grados',
        },
      ],
      skipDuplicates: true,
    });
  });
});
