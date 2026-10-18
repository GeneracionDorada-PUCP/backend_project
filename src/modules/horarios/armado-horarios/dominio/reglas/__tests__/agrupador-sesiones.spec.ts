import { describe, expect, it } from 'vitest';
import { AgrupadorSesiones } from '../agrupador-sesiones.js';
import { AsignacionCurso } from '../../modelo/asignacion-curso.js';
import { BloqueHorario } from '../../modelo/bloque-horario.js';
import { DiaSemana } from '../../modelo/dia-semana.js';
import { Jornada } from '../../modelo/jornada.js';

const jornada = new Jornada(
  Array.from({ length: 6 }, (_, indice) => ({
    id: `f${indice + 1}`,
    orden: indice + 1,
    horaInicio: '08:00',
    horaFin: '08:45',
  })),
  [{ despuesDeHora: 4, duracionMin: 30 }],
);

const agrupador = new AgrupadorSesiones();

describe('AgrupadorSesiones', () => {
  it('junta bloques consecutivos del mismo día en una sola sesión', () => {
    const asignacion = new AsignacionCurso('mat', 'd1', [
      new BloqueHorario(DiaSemana.LUNES, 'f2'),
      new BloqueHorario(DiaSemana.LUNES, 'f1'),
    ]);

    expect(agrupador.agrupar([asignacion], jornada)).toEqual([
      { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
    ]);
  });

  it('separa en sesiones distintas los bloques que no son consecutivos', () => {
    const asignacion = new AsignacionCurso('mat', 'd1', [
      new BloqueHorario(DiaSemana.LUNES, 'f1'),
      new BloqueHorario(DiaSemana.LUNES, 'f3'),
    ]);

    const sesiones = agrupador.agrupar([asignacion], jornada);

    expect(sesiones.map((sesion) => sesion.franjaIds)).toEqual([['f1'], ['f3']]);
  });

  it('separa por día aunque la franja sea la misma', () => {
    const asignacion = new AsignacionCurso('mat', 'd1', [
      new BloqueHorario(DiaSemana.LUNES, 'f1'),
      new BloqueHorario(DiaSemana.MARTES, 'f1'),
    ]);

    expect(agrupador.agrupar([asignacion], jornada).map((sesion) => sesion.dia)).toEqual([
      DiaSemana.LUNES,
      DiaSemana.MARTES,
    ]);
  });

  it('une franjas a ambos lados del receso', () => {
    const asignacion = new AsignacionCurso('mat', 'd1', [
      new BloqueHorario(DiaSemana.LUNES, 'f4'),
      new BloqueHorario(DiaSemana.LUNES, 'f5'),
    ]);

    expect(agrupador.agrupar([asignacion], jornada)[0].franjaIds).toEqual(['f4', 'f5']);
  });

  it('ordena las sesiones por día y hora entre varios cursos', () => {
    const matematica = new AsignacionCurso('mat', 'd1', [
      new BloqueHorario(DiaSemana.MARTES, 'f1'),
    ]);
    const comunicacion = new AsignacionCurso('com', 'd2', [
      new BloqueHorario(DiaSemana.LUNES, 'f2'),
    ]);
    const ingles = new AsignacionCurso('ing', 'd3', [new BloqueHorario(DiaSemana.LUNES, 'f1')]);

    const sesiones = agrupador.agrupar([matematica, comunicacion, ingles], jornada);

    expect(sesiones.map((sesion) => sesion.componenteId)).toEqual(['ing', 'com', 'mat']);
  });

  it('ignora bloques de franjas que no están en la jornada', () => {
    const asignacion = new AsignacionCurso('mat', 'd1', [
      new BloqueHorario(DiaSemana.LUNES, 'f99'),
    ]);

    expect(agrupador.agrupar([asignacion], jornada)).toEqual([]);
  });
});
