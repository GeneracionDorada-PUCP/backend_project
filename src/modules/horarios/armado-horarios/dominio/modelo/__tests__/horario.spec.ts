import { describe, expect, it } from 'vitest';
import { AsignacionCursoEntity } from '../asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../bloque-horario.entity.js';
import { CodigoErrorHorario } from '../../errores/codigo-error-horario.js';
import { DiaSemana } from '../dia-semana.js';
import { ErrorHorario } from '../../errores/error-horario.js';
import { EstadoHorario } from '../estado-horario.js';
import { HorarioEntity } from '../horario.entity.js';
import type {
  ContextoColocacion,
  CursoDelGrado,
  OcupacionDocente,
} from '../../tipos/horario.types.js';
import { Jornada } from '../jornada.js';
import { CodigoAdvertencia } from '../codigo-advertencia.js';
import { TipoCruce } from '../tipo-cruce.js';

const jornada = new Jornada(
  Array.from({ length: 8 }, (_, indice) => ({
    id: `f${indice + 1}`,
    orden: indice + 1,
    horaInicio: '08:00',
    horaFin: '08:45',
  })),
  [{ despuesDeHora: 4, duracionMin: 30 }],
);

function contexto(parcial: Partial<ContextoColocacion> = {}): ContextoColocacion {
  return { jornada, ocupacionDocente: [], horasSemanales: 4, ...parcial };
}

function capturarError(accion: () => unknown): ErrorHorario {
  try {
    accion();
  } catch (error) {
    if (error instanceof ErrorHorario) {
      return error;
    }
    throw error;
  }
  throw new Error('Se esperaba un ErrorHorario');
}

const CURSOS: CursoDelGrado[] = [
  { componenteId: 'mat', nombre: 'Matemática', horasSemanales: 2 },
  { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 1 },
];

function horarioCompleto(): HorarioEntity {
  return new HorarioEntity({
    seccionId: 's1',
    asignaciones: [
      new AsignacionCursoEntity('mat', 'd1', [
        new BloqueHorarioEntity(DiaSemana.LUNES, 'f1'),
        new BloqueHorarioEntity(DiaSemana.LUNES, 'f2'),
      ]),
      new AsignacionCursoEntity('com', 'd2', [new BloqueHorarioEntity(DiaSemana.MARTES, 'f1')]),
    ],
  });
}

describe('Horario.colocarClase', () => {
  it('crea la asignación y sus bloques la primera vez que se coloca un curso', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });

    const asignacion = horario.colocarClase(
      { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      contexto(),
    );

    expect(asignacion.docenteId).toBe('d1');
    expect(asignacion.cantidadBloques).toBe(2);
    expect(horario.asignaciones).toHaveLength(1);
  });

  it('agrega bloques al mismo curso en otro día sin duplicar la asignación', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    const clase = { componenteId: 'mat', docenteId: 'd1' };

    horario.colocarClase({ ...clase, dia: DiaSemana.LUNES, franjaIds: ['f1'] }, contexto());
    horario.colocarClase({ ...clase, dia: DiaSemana.MARTES, franjaIds: ['f1'] }, contexto());

    expect(horario.asignaciones).toHaveLength(1);
    expect(horario.buscarAsignacion('mat')?.cantidadBloques).toBe(2);
  });

  it('rechaza editar un horario aprobado', () => {
    const horario = new HorarioEntity({ seccionId: 's1', estado: EstadoHorario.PUBLICADO });

    const error = capturarError(() =>
      horario.colocarClase(
        { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1'] },
        contexto(),
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.HORARIO_NO_EDITABLE);
  });

  it('rechaza franjas desconocidas, repetidas o ninguna', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    const base = { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES };

    for (const franjaIds of [['f99'], ['f1', 'f1'], []]) {
      const error = capturarError(() => horario.colocarClase({ ...base, franjaIds }, contexto()));
      expect(error.codigo).toBe(CodigoErrorHorario.FRANJA_INVALIDA);
    }
  });

  it('rechaza franjas que no son consecutivas', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });

    const error = capturarError(() =>
      horario.colocarClase(
        { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f3'] },
        contexto(),
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.BLOQUES_NO_CONTIGUOS);
  });

  it('acepta franjas consecutivas a ambos lados del receso', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });

    const asignacion = horario.colocarClase(
      { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f4', 'f5'] },
      contexto(),
    );

    expect(asignacion.cantidadBloques).toBe(2);
  });

  it('rechaza un docente distinto al ya asignado al curso', () => {
    const horario = horarioCompleto();

    const error = capturarError(() =>
      horario.colocarClase(
        { componenteId: 'mat', docenteId: 'd9', dia: DiaSemana.MIERCOLES, franjaIds: ['f1'] },
        contexto(),
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.DOCENTE_DISTINTO);
  });

  it('rechaza el cruce de sección y no deja nada colocado', () => {
    const horario = horarioCompleto();

    const error = capturarError(() =>
      horario.colocarClase(
        { componenteId: 'ing', docenteId: 'd3', dia: DiaSemana.LUNES, franjaIds: ['f2'] },
        contexto(),
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(error.detalle).toEqual([
      { tipo: TipoCruce.SECCION, dia: DiaSemana.LUNES, franjaId: 'f2' },
    ]);
    expect(horario.buscarAsignacion('ing')).toBeUndefined();
  });

  it('rechaza el cruce de docente con otra sección', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    const ocupacionDocente: OcupacionDocente[] = [
      { docenteId: 'd1', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    const error = capturarError(() =>
      horario.colocarClase(
        { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1'] },
        contexto({ ocupacionDocente }),
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(horario.asignaciones).toHaveLength(0);
  });

  it('rechaza pasar las horas semanales del curso', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    const clase = { componenteId: 'mat', docenteId: 'd1' };
    horario.colocarClase(
      { ...clase, dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      contexto({ horasSemanales: 3 }),
    );

    const error = capturarError(() =>
      horario.colocarClase(
        { ...clase, dia: DiaSemana.MARTES, franjaIds: ['f1', 'f2'] },
        contexto({ horasSemanales: 3 }),
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.HORAS_EXCEDIDAS);
    expect(horario.buscarAsignacion('mat')?.cantidadBloques).toBe(2);
  });

  it('permite colocar un curso cuyas horas semanales no están definidas', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });

    const asignacion = horario.colocarClase(
      { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      contexto({ horasSemanales: null }),
    );

    expect(asignacion.cantidadBloques).toBe(2);
  });
});

describe('Horario.quitarClase', () => {
  it('libera las franjas indicadas', () => {
    const horario = horarioCompleto();

    horario.quitarClase(DiaSemana.LUNES, ['f2']);

    expect(horario.buscarAsignacion('mat')?.cantidadBloques).toBe(1);
  });

  it('falla si alguna franja ya estaba vacía y no libera ninguna', () => {
    const horario = horarioCompleto();

    const error = capturarError(() => horario.quitarClase(DiaSemana.LUNES, ['f1', 'f5']));

    expect(error.codigo).toBe(CodigoErrorHorario.CELDA_VACIA);
    expect(horario.buscarAsignacion('mat')?.cantidadBloques).toBe(2);
  });

  it('rechaza editar un horario aprobado', () => {
    const horario = new HorarioEntity({ seccionId: 's1', estado: EstadoHorario.PUBLICADO });

    expect(capturarError(() => horario.quitarClase(DiaSemana.LUNES, ['f1'])).codigo).toBe(
      CodigoErrorHorario.HORARIO_NO_EDITABLE,
    );
  });
});

describe('Horario.reasignarDocente', () => {
  it('cambia el docente de todos los bloques del curso', () => {
    const horario = horarioCompleto();

    horario.reasignarDocente('mat', 'd3', []);

    expect(horario.buscarAsignacion('mat')?.docenteId).toBe('d3');
  });

  it('rechaza el cambio si el nuevo docente se cruza en alguno de los bloques', () => {
    const horario = horarioCompleto();

    const error = capturarError(() =>
      horario.reasignarDocente('mat', 'd3', [
        { docenteId: 'd3', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f2' },
      ]),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(horario.buscarAsignacion('mat')?.docenteId).toBe('d1');
  });

  it('falla si el curso no está en el horario', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });

    expect(capturarError(() => horario.reasignarDocente('mat', 'd3', [])).codigo).toBe(
      CodigoErrorHorario.ASIGNACION_INEXISTENTE,
    );
  });
});

describe('Horario: docente de un curso sin clases', () => {
  const claseDe = (docenteId: string, franjaId: string) => ({
    componenteId: 'mat',
    docenteId,
    dia: DiaSemana.LUNES,
    franjaIds: [franjaId],
  });

  it('mientras el curso tenga clases, otro docente se rechaza', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    horario.colocarClase(claseDe('d1', 'f1'), contexto());

    const error = capturarError(() => horario.colocarClase(claseDe('d2', 'f2'), contexto()));

    expect(error.codigo).toBe(CodigoErrorHorario.DOCENTE_DISTINTO);
    expect(error.detalle).toEqual({ docenteActualId: 'd1' });
  });

  it('al liberar la última clase el curso queda libre para otro docente', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    horario.colocarClase(claseDe('d1', 'f1'), contexto());
    horario.quitarClase(DiaSemana.LUNES, ['f1']);

    horario.colocarClase(claseDe('d2', 'f2'), contexto());

    const asignacion = horario.buscarAsignacion('mat');
    expect(asignacion?.docenteId).toBe('d2');
    expect(asignacion?.cantidadBloques).toBe(1);
  });

  it('liberar solo una de varias clases no libera al docente', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    horario.colocarClase(claseDe('d1', 'f1'), contexto());
    horario.colocarClase(claseDe('d1', 'f2'), contexto());
    horario.quitarClase(DiaSemana.LUNES, ['f1']);

    const error = capturarError(() => horario.colocarClase(claseDe('d2', 'f3'), contexto()));

    expect(error.codigo).toBe(CodigoErrorHorario.DOCENTE_DISTINTO);
  });

  it('el docente nuevo de un curso sin clases también se revisa por cruces', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    horario.colocarClase(claseDe('d1', 'f1'), contexto());
    horario.quitarClase(DiaSemana.LUNES, ['f1']);

    const error = capturarError(() =>
      horario.colocarClase(
        claseDe('d2', 'f2'),
        contexto({
          ocupacionDocente: [
            { docenteId: 'd2', seccionId: 's9', dia: DiaSemana.LUNES, franjaId: 'f2' },
          ],
        }),
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(horario.buscarAsignacion('mat')?.docenteId).toBe('d1');
  });

  it('un curso sin clases no tiene docente fijo', () => {
    const horario = new HorarioEntity({ seccionId: 's1' });
    horario.colocarClase(claseDe('d1', 'f1'), contexto());
    expect(horario.buscarAsignacion('mat')?.docenteFijo).toBe('d1');

    horario.quitarClase(DiaSemana.LUNES, ['f1']);

    expect(horario.buscarAsignacion('mat')?.docenteFijo).toBeNull();
  });
});

describe('Horario.aprobar y reabrir', () => {
  const ahora = new Date('2026-10-18T10:00:00Z');
  const CON_AULA_BASE = { aulaBaseId: 'base', ocupacion: [] };

  it('sin aula base ni espacio propio rechaza y lista las clases sin aula', () => {
    const horario = horarioCompleto();

    const error = capturarError(() => horario.aprobar('admin1', ahora, CURSOS, []));

    expect(error.codigo).toBe(CodigoErrorHorario.HORARIO_SIN_AULA);
    expect(error.detalle).toEqual([
      expect.objectContaining({ componenteId: 'mat' }),
      expect.objectContaining({ componenteId: 'com' }),
    ]);
  });

  it('aprueba un horario completo y guarda quién y cuándo', () => {
    const horario = horarioCompleto();

    horario.aprobar('admin1', ahora, CURSOS, [], [], CON_AULA_BASE);

    expect(horario.estado).toBe(EstadoHorario.PUBLICADO);
    expect(horario.aprobadoPorId).toBe('admin1');
    expect(horario.fechaAprobacion).toEqual(ahora);
  });

  it('rechaza aprobar un horario incompleto e indica los cursos que faltan', () => {
    const horario = new HorarioEntity({
      seccionId: 's1',
      asignaciones: [
        new AsignacionCursoEntity('mat', 'd1', [new BloqueHorarioEntity(DiaSemana.LUNES, 'f1')]),
      ],
    });

    const error = capturarError(() => horario.aprobar('admin1', ahora, CURSOS, []));

    expect(error.codigo).toBe(CodigoErrorHorario.HORARIO_INCOMPLETO);
    expect((error.detalle as Array<{ componenteId: string }>).map((c) => c.componenteId)).toEqual([
      'mat',
      'com',
    ]);
    expect(horario.estado).toBe(EstadoHorario.BORRADOR);
  });

  it('vuelve a revisar los cruces de docente al aprobar', () => {
    const horario = horarioCompleto();

    const error = capturarError(() =>
      horario.aprobar(
        'admin1',
        ahora,
        CURSOS,
        [{ docenteId: 'd2', seccionId: 's2', dia: DiaSemana.MARTES, franjaId: 'f1' }],
        [],
        CON_AULA_BASE,
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(horario.estado).toBe(EstadoHorario.BORRADOR);
  });

  it('rechaza aprobar un horario con inconsistencias, aunque esté completo', () => {
    const horario = horarioCompleto();

    const error = capturarError(() =>
      horario.aprobar(
        'admin1',
        ahora,
        CURSOS,
        [],
        [
          {
            codigo: CodigoAdvertencia.DOCENTE_NO_DISPONIBLE,
            mensaje: 'El docente ya no está disponible',
            componenteId: 'mat',
            docenteId: 'd1',
          },
        ],
      ),
    );

    expect(error.codigo).toBe(CodigoErrorHorario.HORARIO_INCONSISTENTE);
    expect(error.detalle).toEqual([expect.objectContaining({ componenteId: 'mat' })]);
    expect(horario.estado).toBe(EstadoHorario.BORRADOR);
  });

  it('rechaza aprobar un horario que ya está aprobado', () => {
    const horario = horarioCompleto();
    horario.aprobar('admin1', ahora, CURSOS, [], [], CON_AULA_BASE);

    expect(
      capturarError(() => horario.aprobar('admin1', ahora, CURSOS, [], [], CON_AULA_BASE)).codigo,
    ).toBe(CodigoErrorHorario.ESTADO_INVALIDO);
  });

  it('reabre un horario aprobado, lo vuelve editable y limpia la aprobación', () => {
    const horario = horarioCompleto();
    horario.aprobar('admin1', ahora, CURSOS, [], [], CON_AULA_BASE);

    horario.reabrir();

    expect(horario.estado).toBe(EstadoHorario.BORRADOR);
    expect(horario.aprobadoPorId).toBeNull();
    expect(horario.fechaAprobacion).toBeNull();
    expect(() => horario.quitarClase(DiaSemana.LUNES, ['f1'])).not.toThrow();
  });

  it('rechaza reabrir un horario que está en borrador', () => {
    expect(capturarError(() => horarioCompleto().reabrir()).codigo).toBe(
      CodigoErrorHorario.ESTADO_INVALIDO,
    );
  });
});
