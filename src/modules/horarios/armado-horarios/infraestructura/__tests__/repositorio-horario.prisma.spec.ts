import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { aHorario } from '../mapeadores.js';
import { RepositorioHorarioPrisma } from '../repositorio-horario.prisma.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { Jornada } from '../../dominio/modelo/jornada.js';

const HORARIO_ID = 'horario-1';

/** Jornada de seis franjas (f1 a f6) para colocar clases en las pruebas. */
function jornadaDePrueba(): Jornada {
  return new Jornada(
    Array.from({ length: 6 }, (_, i) => ({
      id: `f${i + 1}`,
      orden: i + 1,
      horaInicio: '08:00',
      horaFin: '08:45',
    })),
    [],
  );
}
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
  aulaBaseId: string | null = null,
) {
  return {
    id: HORARIO_ID,
    seccion_grado_anio_id: 'seccion-1',
    estado: EstadoHorario.BORRADOR,
    aprobado_por_id: null,
    fecha_publicacion: null,
    fecha_creacion: MODIFICADO,
    fecha_modificacion: MODIFICADO,
    seccion_grado_anio: { anio_escolar_id: 'anio-2026', espacio_id: aulaBaseId },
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
      update: vi.fn().mockResolvedValue({}),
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

describe('RepositorioHorarioPrisma: espacio propio de las clases', () => {
  const conEspacio = (id: string, dia: string, franja: string, espacioId: string | null) => ({
    ...bloque(id, dia, franja),
    espacio_id: espacioId,
  });

  it('al leer, cada bloque trae su espacio propio (o null)', () => {
    const { horario } = crearRepositorio({
      registro: registroHorario([
        conEspacio('b1', DiaSemana.MARTES, 'f5', 'sala'),
        conEspacio('b2', DiaSemana.MARTES, 'f6', null),
      ]),
    });

    expect(horario.asignaciones[0]!.bloques.map((b) => b.espacioId)).toEqual(['sala', null]);
  });

  it('al colocar una clase con espacio propio, los bloques nuevos se guardan con ese espacio', async () => {
    const { repositorio, horario, tx } = crearRepositorio();
    horario.colocarClase(
      {
        componenteId: 'curso-1',
        docenteId: 'd1',
        dia: DiaSemana.LUNES,
        franjaIds: ['f1'],
        espacioId: 'sala',
      },
      { jornada: jornadaDePrueba(), ocupacionDocente: [], horasSemanales: null },
    );

    await repositorio.guardar(horario);

    expect(tx.bloque_horario.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ franja_horaria_id: 'f1', espacio_id: 'sala' })],
    });
  });

  it('al cambiar solo el espacio de una clase, actualiza esos bloques sin borrarlos ni recrearlos', async () => {
    const { repositorio, horario, tx } = crearRepositorio({
      registro: registroHorario([
        conEspacio('b1', DiaSemana.MARTES, 'f5', null),
        conEspacio('b2', DiaSemana.MARTES, 'f6', null),
      ]),
    });
    horario.cambiarEspacio(DiaSemana.MARTES, ['f5', 'f6'], 'sala');

    await repositorio.guardar(horario);

    expect(tx.bloque_horario.update).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: { espacio_id: 'sala' },
    });
    expect(tx.bloque_horario.update).toHaveBeenCalledWith({
      where: { id: 'b2' },
      data: { espacio_id: 'sala' },
    });
    expect(tx.bloque_horario.deleteMany).not.toHaveBeenCalled();
    expect(tx.bloque_horario.createMany).not.toHaveBeenCalled();
  });

  it('si la base rechaza la clase porque el espacio ya está ocupado, responde un cruce de espacio', async () => {
    const { repositorio, horario, tx } = crearRepositorio();
    horario.colocarClase(
      {
        componenteId: 'curso-1',
        docenteId: 'd1',
        dia: DiaSemana.LUNES,
        franjaIds: ['f1'],
        espacioId: 'sala',
      },
      { jornada: jornadaDePrueba(), ocupacionDocente: [], horasSemanales: null },
    );
    tx.bloque_horario.createMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicado', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['espacio_id', 'dia_semana', 'franja_horaria_id'] },
      }),
    );

    const falla = repositorio.guardar(horario);

    await expect(falla).rejects.toMatchObject({
      response: {
        codigo: 'CRUCE',
        detalle: [expect.objectContaining({ tipo: 'ESPACIO', espacioId: 'sala', franjaId: 'f1' })],
      },
    });
  });

  it('si el espacio no cambió no escribe nada en los bloques', async () => {
    const { repositorio, horario, tx } = crearRepositorio();

    await repositorio.guardar(horario);

    expect(tx.bloque_horario.update).not.toHaveBeenCalled();
  });

  describe('última defensa contra choques de espacio', () => {
    const colocarEnLunes = (
      horario: ReturnType<typeof crearRepositorio>['horario'],
      espacioId?: string,
    ) =>
      horario.colocarClase(
        {
          componenteId: 'curso-1',
          docenteId: 'd1',
          dia: DiaSemana.LUNES,
          franjaIds: ['f1'],
          ...(espacioId ? { espacioId } : {}),
        },
        {
          jornada: jornadaDePrueba(),
          ocupacionDocente: [],
          horasSemanales: null,
          aulaBaseId: 'base',
        },
      );

    const bloqueosDeEspacio = (tx: ReturnType<typeof crearRepositorio>['tx']) =>
      tx.$executeRaw.mock.calls.filter(
        (llamada) =>
          (llamada[0] as TemplateStringsArray).join('').includes('pg_advisory_xact_lock') &&
          llamada.slice(1).some((valor) => valor === 7003),
      );

    it('bloquea el espacio efectivo de la clase nueva: su aula base si no tiene espacio propio', async () => {
      const { repositorio, horario, tx } = crearRepositorio({
        registro: registroHorario(undefined, 'base'),
      });
      colocarEnLunes(horario);

      await repositorio.guardar(horario);

      expect(bloqueosDeEspacio(tx)).toHaveLength(1);
      expect(bloqueosDeEspacio(tx)[0]!.slice(1)).toContain('base');
    });

    it('si otra sección ya ocupa ese aula a esa hora, rechaza con un cruce de espacio y no escribe', async () => {
      const { repositorio, horario, tx } = crearRepositorio({
        registro: registroHorario(undefined, 'base'),
      });
      colocarEnLunes(horario);
      tx.bloque_horario.findMany.mockImplementation(({ where }: { where: { AND?: unknown } }) =>
        Promise.resolve(
          where.AND
            ? [
                {
                  dia_semana: DiaSemana.LUNES,
                  franja_horaria_id: 'f1',
                  asignacion_curso: { horario: { seccion_grado_anio_id: 'otra' } },
                },
              ]
            : [],
        ),
      );

      const falla = repositorio.guardar(horario);

      await expect(falla).rejects.toMatchObject({
        response: {
          codigo: 'CRUCE',
          detalle: [
            expect.objectContaining({ tipo: 'ESPACIO', seccionId: 'otra', franjaId: 'f1' }),
          ],
        },
      });
      expect(tx.bloque_horario.createMany).not.toHaveBeenCalled();
    });

    it('una clase sin espacio propio en una sección sin aula base no toma ningún bloqueo de espacio', async () => {
      const { repositorio, horario, tx } = crearRepositorio();
      horario.colocarClase(
        { componenteId: 'curso-1', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1'] },
        { jornada: jornadaDePrueba(), ocupacionDocente: [], horasSemanales: null },
      );

      await repositorio.guardar(horario);

      expect(bloqueosDeEspacio(tx)).toHaveLength(0);
    });

    it('si no hay clases nuevas ni cambios de espacio no revisa nada de espacios', async () => {
      const { repositorio, horario, tx } = crearRepositorio({
        registro: registroHorario(undefined, 'base'),
      });

      await repositorio.guardar(horario);

      expect(bloqueosDeEspacio(tx)).toHaveLength(0);
    });
  });
});
