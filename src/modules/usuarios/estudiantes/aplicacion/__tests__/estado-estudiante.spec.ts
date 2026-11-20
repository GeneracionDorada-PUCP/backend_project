/**
 * @description Pruebas del estado que se muestra de cada estudiante: activo si tiene una matrícula vigente en el
 * año escolar activo; sin año activo no hay estado. Se calcula con una sola consulta por lista.
 */
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import {
  ConsultaMatriculaVigente,
  type MatriculasVigentes,
} from '../../dominio/consulta-matricula-vigente.js';
import { RepositorioEstudiantesPrisma } from '../../infraestructura/repositorio-estudiantes.prisma.js';
import { EstudiantesService } from '../estudiantes.service.js';

function estudiantePrisma(id: string): object {
  return {
    id,
    codigo_estudiante: `EST-${id}`,
    fecha_creacion: new Date('2026-01-01'),
    fecha_modificacion: new Date('2026-01-01'),
    fecha_eliminacion: null,
    persona: {
      id: `persona-${id}`,
      nombres: 'Lucía',
      apellido_paterno: 'Rojas',
      apellido_materno: null,
      dni: '12345678',
    },
    estudiante_apoderado: [],
  };
}

function crearServicio(registros: object[], matriculas: MatriculasVigentes) {
  const prisma = {
    estudiante: {
      findMany: vi.fn().mockResolvedValue(registros),
      findUnique: vi.fn().mockResolvedValue(registros[0]),
    },
  };
  const deEstudiantes = vi.fn().mockResolvedValue(matriculas);
  const consulta = { deEstudiantes } as unknown as ConsultaMatriculaVigente;
  return {
    servicio: new EstudiantesService(
      new RepositorioEstudiantesPrisma(prisma as unknown as PrismaService),
      consulta,
    ),
    deEstudiantes,
  };
}

describe('EstudiantesService: estado del estudiante', () => {
  it('CA-68: con matrícula vigente en el año activo está ACTIVO; sin ella, INACTIVO', async () => {
    const { servicio } = crearServicio([estudiantePrisma('1'), estudiantePrisma('2')], {
      hayAnioActivo: true,
      vigentes: new Set(['1']),
    });

    const lista = await servicio.findAll();

    expect(lista.map((e) => e.estado)).toEqual(['ACTIVO', 'INACTIVO']);
  });

  it('CA-68: sin año escolar activo no hay estado (no se marca a nadie como inactivo)', async () => {
    const { servicio } = crearServicio([estudiantePrisma('1')], {
      hayAnioActivo: false,
      vigentes: new Set(),
    });

    const [estudiante] = await servicio.findAll();

    expect(estudiante.estado).toBeNull();
  });

  it('CA-68: la lista pregunta por las matrículas una sola vez para todos los estudiantes', async () => {
    const { servicio, deEstudiantes } = crearServicio(
      [estudiantePrisma('1'), estudiantePrisma('2'), estudiantePrisma('3')],
      { hayAnioActivo: true, vigentes: new Set() },
    );

    await servicio.findAll();

    expect(deEstudiantes).toHaveBeenCalledTimes(1);
    expect(deEstudiantes).toHaveBeenCalledWith(['1', '2', '3']);
  });

  it('CA-68: findOne también calcula el estado', async () => {
    const { servicio } = crearServicio([estudiantePrisma('1')], {
      hayAnioActivo: true,
      vigentes: new Set(['1']),
    });

    const estudiante = await servicio.findOne('1');

    expect(estudiante.estado).toBe('ACTIVO');
  });
});
