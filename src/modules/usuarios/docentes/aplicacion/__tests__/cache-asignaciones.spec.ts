/**
 * @fileoverview Pruebas unitarias para la memoria caché y optimización de consultas
 * de asignaciones docentes.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Valida el comportamiento de la caché en memoria y la omisión de relaciones pesadas.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import type { DocenteEntity } from '../../dominio/docente.entity.js';
import { DocentesService } from '../docentes.service.js';
import { RepositorioDocentesPrisma } from '../../infraestructura/repositorio-docentes.prisma.js';
import { crearServiciosDocentes } from './servicios-docentes.js';

function crearServicioConDatos() {
  const asignacionMock = {
    id: 'asig-1',
    docente_componente: {
      componente_curricular: {
        id: 'comp-1',
        nombre: 'Matemática',
        codigo: 'MAT-1',
        horas_semanas: 4,
        area_curricular: { id: 'area-1', nombre: 'Ciencias' },
      },
    },
    horario: {
      id: 'hor-1',
      estado: 'PUBLICADO',
      fecha_publicacion: new Date(),
      seccion_grado_anio: {
        id: 'sec-1',
        nombre: 'A',
        aforo: 30,
        grado: { id: 'gra-1', nombre: '1° Secundaria' },
        anio_escolar: { id: 'anio-1', anio: 2026, activo: 'ACTIVO' },
        matricula: [{ id: 'mat-1' }, { id: 'mat-2' }],
      },
    },
  };

  const prisma = {
    asignacion_curso: {
      findMany: vi.fn().mockResolvedValue([asignacionMock]),
      findFirst: vi.fn().mockResolvedValue(asignacionMock),
    },
    cuenta_usuario: {
      findUnique: vi.fn().mockResolvedValue({ persona: { docente: { id: 'docente-1' } } }),
    },
  };

  const servicio = crearServiciosDocentes(prisma, {
    warn: vi.fn(),
    log: vi.fn(),
  } as unknown as LoggerService).asignaciones;

  return { servicio, prisma, asignacionMock };
}

describe('DocentesService: Caché y optimización de asignaciones', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retorna la información desde caché en llamadas consecutivas a findMisAsignaciones', async () => {
    const { servicio, prisma } = crearServicioConDatos();

    const resultado1 = await servicio.findMisAsignaciones('cuenta-1', {});
    const resultado2 = await servicio.findMisAsignaciones('cuenta-1', {});

    expect(resultado1).toEqual(resultado2);
    expect(prisma.cuenta_usuario.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.asignacion_curso.findMany).toHaveBeenCalledTimes(1);
  });

  it('retorna la información desde caché en llamadas consecutivas a findAsignaciones', async () => {
    const { servicio, prisma } = crearServicioConDatos();
    const spyFindOne = vi
      .spyOn(RepositorioDocentesPrisma.prototype, 'obtener')
      .mockResolvedValue({ docente: {} as DocenteEntity, dadoDeBaja: false });

    const resultado1 = await servicio.findAsignaciones('docente-1', {});
    const resultado2 = await servicio.findAsignaciones('docente-1', {});

    expect(resultado1).toEqual(resultado2);
    expect(spyFindOne).toHaveBeenCalledTimes(1);
    expect(prisma.asignacion_curso.findMany).toHaveBeenCalledTimes(1);
  });

  it('la consulta omite bloque_horario para optimizar la carga', async () => {
    const { servicio, prisma } = crearServicioConDatos();

    await servicio.findMisAsignaciones('cuenta-1', {});

    const queryArgs = prisma.asignacion_curso.findMany.mock.calls[0][0];
    expect(queryArgs.include.bloque_horario).toBeUndefined();
  });

  it('permite invalidar la caché manualmente', async () => {
    const { servicio, prisma } = crearServicioConDatos();

    await servicio.findMisAsignaciones('cuenta-1', {});
    expect(prisma.asignacion_curso.findMany).toHaveBeenCalledTimes(1);

    servicio.invalidarCacheAsignaciones();

    await servicio.findMisAsignaciones('cuenta-1', {});
    expect(prisma.asignacion_curso.findMany).toHaveBeenCalledTimes(2);
  });
});
