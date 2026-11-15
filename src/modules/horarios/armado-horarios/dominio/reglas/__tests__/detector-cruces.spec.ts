import { describe, expect, it } from 'vitest';
import { BloqueHorarioEntity } from '../../modelo/bloque-horario.entity.js';
import { DetectorCruces } from '../detector-cruces.js';
import { DiaSemana } from '../../modelo/dia-semana.js';
import { TipoCruce } from '../../modelo/tipo-cruce.js';

const detector = new DetectorCruces();

describe('DetectorCruces.detectar', () => {
  it('no encuentra cruces cuando todo está libre', () => {
    const cruces = detector.detectar(
      { docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      [new BloqueHorarioEntity(DiaSemana.MARTES, 'f1')],
      [{ docenteId: 'd1', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f3' }],
    );

    expect(cruces).toEqual([]);
  });

  it('detecta el cruce de sección con un bloque ya ocupado el mismo día y franja', () => {
    const cruces = detector.detectar(
      { docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      [new BloqueHorarioEntity(DiaSemana.LUNES, 'f2')],
      [],
    );

    expect(cruces).toEqual([{ tipo: TipoCruce.SECCION, dia: DiaSemana.LUNES, franjaId: 'f2' }]);
  });

  it('detecta el cruce de docente con otra sección e indica cuál', () => {
    const cruces = detector.detectar(
      { docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1'] },
      [],
      [{ docenteId: 'd1', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' }],
    );

    expect(cruces).toEqual([
      { tipo: TipoCruce.DOCENTE, dia: DiaSemana.LUNES, franjaId: 'f1', seccionId: 's2' },
    ]);
  });

  it('ignora la ocupación de otros docentes y de otros días', () => {
    const cruces = detector.detectar(
      { docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1'] },
      [],
      [
        { docenteId: 'd2', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
        { docenteId: 'd1', seccionId: 's2', dia: DiaSemana.MARTES, franjaId: 'f1' },
      ],
    );

    expect(cruces).toEqual([]);
  });

  it('reporta todos los cruces juntos', () => {
    const cruces = detector.detectar(
      { docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      [new BloqueHorarioEntity(DiaSemana.LUNES, 'f1')],
      [{ docenteId: 'd1', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f2' }],
    );

    expect(cruces.map((cruce) => cruce.tipo)).toEqual([TipoCruce.SECCION, TipoCruce.DOCENTE]);
  });
});

describe('DetectorCruces.detectarDeDocente', () => {
  it('encuentra los bloques en que el docente ya está ocupado', () => {
    const cruces = detector.detectarDeDocente(
      'd1',
      [
        new BloqueHorarioEntity(DiaSemana.LUNES, 'f1'),
        new BloqueHorarioEntity(DiaSemana.MARTES, 'f2'),
      ],
      [{ docenteId: 'd1', seccionId: 's2', dia: DiaSemana.MARTES, franjaId: 'f2' }],
    );

    expect(cruces).toEqual([
      { tipo: TipoCruce.DOCENTE, dia: DiaSemana.MARTES, franjaId: 'f2', seccionId: 's2' },
    ]);
  });
});
