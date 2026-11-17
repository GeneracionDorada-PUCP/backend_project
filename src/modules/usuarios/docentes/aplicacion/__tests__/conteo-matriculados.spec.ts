import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import type { DocenteEntity } from '../../dominio/docente.entity.js';
import { DocentesService } from '../docentes.service.js';
import { RepositorioDocentesPrisma } from '../../infraestructura/repositorio-docentes.prisma.js';
import { crearServiciosDocentes } from './servicios-docentes.js';

/** Inclusión esperada: solo las matrículas confirmadas cuentan como estudiantes del curso */
const SOLO_CONFIRMADAS = { where: { estado: 'CONFIRMADA' }, select: { id: true } };

function crearServicio() {
  const prisma = {
    asignacion_curso: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    cuenta_usuario: {
      findUnique: vi.fn().mockResolvedValue({ persona: { docente: { id: 'docente-1' } } }),
    },
  };
  const servicio = crearServiciosDocentes(prisma, {
    warn: vi.fn(),
    log: vi.fn(),
  } as unknown as LoggerService).asignaciones;
  return { servicio, prisma };
}

function matriculaIncluida(argumentos: unknown): unknown {
  return (
    argumentos as {
      include: {
        horario: { include: { seccion_grado_anio: { include: { matricula: unknown } } } };
      };
    }
  ).include.horario.include.seccion_grado_anio.include.matricula;
}

describe('DocentesService: estudiantes de cada curso del docente', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('el listado de asignaciones cuenta solo las matrículas confirmadas', async () => {
    const { servicio, prisma } = crearServicio();
    vi.spyOn(RepositorioDocentesPrisma.prototype, 'obtener').mockResolvedValue({
      docente: {} as DocenteEntity,
      dadoDeBaja: false,
    });

    await servicio.findAsignaciones('docente-1', {});

    expect(matriculaIncluida(prisma.asignacion_curso.findMany.mock.calls[0][0])).toEqual(
      SOLO_CONFIRMADAS,
    );
  });

  it('el detalle de una asignación del docente cuenta solo las matrículas confirmadas', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.findMiAsignacionPorId('cuenta-1', 'asignacion-1').catch(() => undefined);

    expect(matriculaIncluida(prisma.asignacion_curso.findFirst.mock.calls[0][0])).toEqual(
      SOLO_CONFIRMADAS,
    );
  });
});
