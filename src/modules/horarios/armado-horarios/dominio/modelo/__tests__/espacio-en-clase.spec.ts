import { describe, expect, it } from 'vitest';
import { CodigoErrorHorario } from '../../errores/codigo-error-horario.js';
import { ErrorHorario } from '../../errores/error-horario.js';
import { AgrupadorSesiones } from '../../reglas/agrupador-sesiones.js';
import { AsignacionCursoEntity } from '../asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../bloque-horario.entity.js';
import { DiaSemana } from '../dia-semana.js';
import { EstadoHorario } from '../estado-horario.js';
import { HorarioEntity } from '../horario.entity.js';
import { Jornada } from '../jornada.js';

/** El espacio (aula o sala) donde se da cada clase: se guarda en sus bloques. */

const jornada = new Jornada(
  Array.from({ length: 6 }, (_, i) => ({
    id: `f${i + 1}`,
    orden: i + 1,
    horaInicio: '08:00',
    horaFin: '08:45',
  })),
  [],
);
const CONTEXTO = { jornada, ocupacionDocente: [], horasSemanales: null };

function horarioVacio(estado = EstadoHorario.BORRADOR): HorarioEntity {
  return new HorarioEntity({ seccionId: 's1', estado });
}

function espaciosDe(horario: HorarioEntity): Array<string | null> {
  return horario.asignaciones.flatMap((a) => a.bloques.map((b) => b.espacioId));
}

describe('BloqueHorarioEntity', () => {
  it('sin espacio propio queda en null', () => {
    expect(new BloqueHorarioEntity(DiaSemana.LUNES, 'f1').espacioId).toBeNull();
  });

  it('conserva el espacio propio indicado', () => {
    expect(new BloqueHorarioEntity(DiaSemana.LUNES, 'f1', 'b1', 'e1').espacioId).toBe('e1');
  });
});

describe('HorarioEntity.colocarClase con espacio', () => {
  it('guarda el espacio en todos los bloques de la clase', () => {
    const horario = horarioVacio();

    horario.colocarClase(
      {
        componenteId: 'mus',
        docenteId: 'd1',
        dia: DiaSemana.LUNES,
        franjaIds: ['f1', 'f2'],
        espacioId: 'sala',
      },
      CONTEXTO,
    );

    expect(espaciosDe(horario)).toEqual(['sala', 'sala']);
  });

  it('sin espacio propio los bloques quedan en null: la clase usará el aula de la sección', () => {
    const horario = horarioVacio();

    horario.colocarClase(
      { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1'] },
      CONTEXTO,
    );

    expect(espaciosDe(horario)).toEqual([null]);
  });
});

describe('HorarioEntity.cambiarEspacio', () => {
  function conClase(estado: EstadoHorario = EstadoHorario.BORRADOR) {
    const horario = horarioVacio();
    horario.colocarClase(
      { componenteId: 'mus', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      CONTEXTO,
    );
    return estado === EstadoHorario.BORRADOR
      ? horario
      : new HorarioEntity({
          seccionId: 's1',
          estado,
          asignaciones: [
            new AsignacionCursoEntity('mus', 'd1', [
              new BloqueHorarioEntity(DiaSemana.LUNES, 'f1'),
              new BloqueHorarioEntity(DiaSemana.LUNES, 'f2'),
            ]),
          ],
        });
  }

  it('cambia el espacio de las franjas indicadas y conserva el identificador de cada bloque', () => {
    const horario = new HorarioEntity({
      seccionId: 's1',
      asignaciones: [
        new AsignacionCursoEntity('mus', 'd1', [
          new BloqueHorarioEntity(DiaSemana.LUNES, 'f1', 'b1'),
          new BloqueHorarioEntity(DiaSemana.LUNES, 'f2', 'b2'),
        ]),
      ],
    });

    horario.cambiarEspacio(DiaSemana.LUNES, ['f1', 'f2'], 'sala');

    const bloques = horario.asignaciones[0]!.bloques;
    expect(bloques.map((b) => [b.id, b.espacioId])).toEqual([
      ['b1', 'sala'],
      ['b2', 'sala'],
    ]);
  });

  it('con null devuelve la clase al aula de la sección', () => {
    const horario = conClase();
    horario.cambiarEspacio(DiaSemana.LUNES, ['f1', 'f2'], 'sala');

    horario.cambiarEspacio(DiaSemana.LUNES, ['f1', 'f2'], null);

    expect(espaciosDe(horario)).toEqual([null, null]);
  });

  it('solo cambia las franjas pedidas', () => {
    const horario = conClase();

    horario.cambiarEspacio(DiaSemana.LUNES, ['f2'], 'sala');

    expect(espaciosDe(horario)).toEqual([null, 'sala']);
  });

  it('una franja sin clase se rechaza con CELDA_VACIA', () => {
    const horario = conClase();

    try {
      horario.cambiarEspacio(DiaSemana.MARTES, ['f1'], 'sala');
      expect.unreachable();
    } catch (error) {
      expect((error as ErrorHorario).codigo).toBe(CodigoErrorHorario.CELDA_VACIA);
    }
  });

  it('en un horario aprobado no se puede cambiar', () => {
    const horario = conClase(EstadoHorario.PUBLICADO);

    try {
      horario.cambiarEspacio(DiaSemana.LUNES, ['f1'], 'sala');
      expect.unreachable();
    } catch (error) {
      expect((error as ErrorHorario).codigo).toBe(CodigoErrorHorario.HORARIO_NO_EDITABLE);
    }
  });
});

describe('AgrupadorSesiones con espacio', () => {
  const agrupador = new AgrupadorSesiones();

  it('bloques consecutivos con espacios distintos forman sesiones distintas', () => {
    const asignacion = new AsignacionCursoEntity('mus', 'd1', [
      new BloqueHorarioEntity(DiaSemana.LUNES, 'f1', undefined, 'sala'),
      new BloqueHorarioEntity(DiaSemana.LUNES, 'f2'),
    ]);

    const sesiones = agrupador.agrupar([asignacion], jornada);

    expect(sesiones.map((s) => [s.franjaIds, s.espacioId])).toEqual([
      [['f1'], 'sala'],
      [['f2'], undefined],
    ]);
  });

  it('bloques consecutivos con el mismo espacio siguen siendo una sola sesión que lo lleva', () => {
    const asignacion = new AsignacionCursoEntity('mus', 'd1', [
      new BloqueHorarioEntity(DiaSemana.LUNES, 'f1', undefined, 'sala'),
      new BloqueHorarioEntity(DiaSemana.LUNES, 'f2', undefined, 'sala'),
    ]);

    expect(agrupador.agrupar([asignacion], jornada)).toEqual([
      {
        componenteId: 'mus',
        docenteId: 'd1',
        dia: DiaSemana.LUNES,
        franjaIds: ['f1', 'f2'],
        espacioId: 'sala',
      },
    ]);
  });
});
