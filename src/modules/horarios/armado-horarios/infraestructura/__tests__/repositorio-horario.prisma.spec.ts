import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { aHorario } from '../mapeadores.js';
import { RepositorioHorarioPrisma } from '../repositorio-horario.prisma.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';

const HORARIO_ID = 'horario-1';
const MODIFICADO = new Date('2026-10-20T10:00:00.000Z');

/** Bloque tal como lo devuelve Prisma */
function bloque(id: string, dia: string, franja: string) {
  return {
    id,
    horario_id: HORARIO_ID,
    asignacion_curso_id: 'asig-1',
    dia_semana: dia,
    franja_horaria_id: franja,
  };
}

/** Horario guardado con un curso de 2 horas (martes, franjas f5 y f6) del docente d1 */
function registroHorario(
  bloques = [bloque('b1', DiaSemana.MARTES, 'f5'), bloque('b2', DiaSemana.MARTES, 'f6')],
) {
  return {
    id: HORARIO_ID,
    seccion_grado_anio_id: 'seccion-1',
    estado: EstadoHorario.BORRADOR,
    aprobado_por_id: null,
    fecha_publicacion: null,
    fecha_creacion: MODIFICADO,
    fecha_modificacion: MODIFICADO,
    seccion_grado_anio: { anio_escolar_id: 'anio-2026' },
    asignacion_curso: [
      {
        id: 'asig-1',
        horario_id: HORARIO_ID,
        docente_id: 'd1',
        componente_curricular_id: 'curso-1',
        bloque_horario: bloques,
      },
    ],
  };
}

function crearRepositorio(opciones: { entregables?: number; registro?: unknown } = {}) {
  const registro = opciones.registro ?? registroHorario();
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    horario: {
      findUnique: vi.fn().mockResolvedValue(registro),
      update: vi.fn().mockResolvedValue({}),
    },
    bloque_horario: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    asignacion_curso: {
      create: vi.fn().mockResolvedValue({ id: 'asig-nueva' }),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
    },
    entregable: { count: vi.fn().mockResolvedValue(opciones.entregables ?? 0) },
  };
  const prisma = {
    $transaction: vi.fn((operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
  };
  const repositorio = new RepositorioHorarioPrisma(prisma as unknown as PrismaService);
  const horario = aHorario(registro as Parameters<typeof aHorario>[0]);
  return { repositorio, horario, tx };
}

/** Indica si alguna consulta cruda bloqueó la fila de la asignación con FOR UPDATE */
function bloqueoFilaAsignacion(tx: ReturnType<typeof crearRepositorio>['tx']): boolean {
  return tx.$executeRaw.mock.calls.some((llamada) =>
    (llamada[0] as TemplateStringsArray).join('').includes('FOR UPDATE'),
  );
}

describe('RepositorioHorarioPrisma.guardar: curso que se queda sin clases', () => {
  it('al liberar la única clase del curso, borra su asignación', async () => {
    const { repositorio, horario, tx } = crearRepositorio();
    horario.quitarClase(DiaSemana.MARTES, ['f5', 'f6']);

    await repositorio.guardar(horario);

    expect(tx.asignacion_curso.delete).toHaveBeenCalledWith({ where: { id: 'asig-1' } });
    expect(bloqueoFilaAsignacion(tx)).toBe(true);
  });

  it('si el curso ya tiene entregables, conserva la asignación y solo quita las clases', async () => {
    const { repositorio, horario, tx } = crearRepositorio({ entregables: 2 });
    horario.quitarClase(DiaSemana.MARTES, ['f5', 'f6']);

    await repositorio.guardar(horario);

    expect(tx.asignacion_curso.delete).not.toHaveBeenCalled();
    expect(tx.bloque_horario.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['b1', 'b2'] } },
    });
  });

  it('al liberar solo una de sus clases, el curso sigue asignado', async () => {
    const { repositorio, horario, tx } = crearRepositorio();
    horario.quitarClase(DiaSemana.MARTES, ['f5']);

    await repositorio.guardar(horario);

    expect(tx.asignacion_curso.delete).not.toHaveBeenCalled();
    expect(tx.bloque_horario.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['b1'] } } });
    expect(bloqueoFilaAsignacion(tx)).toBe(false);
  });

  it('un curso que ya estaba sin clases en la base también se limpia al guardar', async () => {
    const { repositorio, horario, tx } = crearRepositorio({ registro: registroHorario([]) });

    await repositorio.guardar(horario);

    expect(tx.asignacion_curso.delete).toHaveBeenCalledWith({ where: { id: 'asig-1' } });
  });
});
