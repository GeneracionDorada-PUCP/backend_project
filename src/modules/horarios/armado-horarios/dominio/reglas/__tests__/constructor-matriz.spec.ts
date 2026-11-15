import { describe, expect, it } from 'vitest';
import { AsignacionCursoEntity } from '../../modelo/asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../../modelo/bloque-horario.entity.js';
import { ConstructorMatriz } from '../constructor-matriz.js';
import { DiaSemana } from '../../modelo/dia-semana.js';
import { Jornada } from '../../modelo/jornada.js';
import type { FilaFranja } from '../../tipos/matriz.types.js';
import { TipoCelda } from '../../modelo/tipo-celda.js';
import { TipoFila } from '../../modelo/tipo-fila.js';

function crearJornada(): Jornada {
  const horas = [
    ['08:00', '08:45'],
    ['08:45', '09:30'],
    ['09:30', '10:15'],
    ['10:15', '11:00'],
    ['11:30', '12:15'],
  ];
  return new Jornada(
    horas.map(([horaInicio, horaFin], indice) => ({
      id: `f${indice + 1}`,
      orden: indice + 1,
      horaInicio,
      horaFin,
    })),
    [{ despuesDeHora: 4, duracionMin: 30 }],
  );
}

const constructor = new ConstructorMatriz();

function filasDeFranja(matriz: ReturnType<ConstructorMatriz['construir']>): FilaFranja[] {
  return matriz.filas.filter((fila): fila is FilaFranja => fila.tipo === TipoFila.FRANJA);
}

describe('ConstructorMatriz', () => {
  it('arma una fila por franja y una de receso después de la hora indicada', () => {
    const matriz = constructor.construir([], crearJornada());

    expect(matriz.filas.map((fila) => fila.tipo)).toEqual([
      TipoFila.FRANJA,
      TipoFila.FRANJA,
      TipoFila.FRANJA,
      TipoFila.FRANJA,
      TipoFila.RECESO,
      TipoFila.FRANJA,
    ]);
  });

  it('calcula las horas del receso a partir del fin de la franja anterior', () => {
    const receso = constructor.construir([], crearJornada()).filas[4];

    expect(receso).toEqual({
      tipo: TipoFila.RECESO,
      despuesDeHora: 4,
      horaInicio: '11:00',
      horaFin: '11:30',
      duracionMin: 30,
    });
  });

  it('deja vacías las celdas sin clase', () => {
    const franja = filasDeFranja(constructor.construir([], crearJornada()))[0];

    expect(Object.values(franja.celdas).every((celda) => celda.tipo === TipoCelda.VACIA)).toBe(
      true,
    );
  });

  it('marca el inicio de una clase con su alto y las franjas siguientes como continuación', () => {
    const asignacion = new AsignacionCursoEntity('mat', 'd1', [
      new BloqueHorarioEntity(DiaSemana.LUNES, 'f2'),
      new BloqueHorarioEntity(DiaSemana.LUNES, 'f3'),
    ]);

    const filas = filasDeFranja(constructor.construir([asignacion], crearJornada()));

    expect(filas[0].celdas[DiaSemana.LUNES]).toEqual({ tipo: TipoCelda.VACIA });
    expect(filas[1].celdas[DiaSemana.LUNES]).toEqual({
      tipo: TipoCelda.INICIO,
      componenteId: 'mat',
      docenteId: 'd1',
      alto: 2,
    });
    expect(filas[2].celdas[DiaSemana.LUNES]).toEqual({
      tipo: TipoCelda.CONTINUACION,
      componenteId: 'mat',
      docenteId: 'd1',
    });
    expect(filas[1].celdas[DiaSemana.MARTES]).toEqual({ tipo: TipoCelda.VACIA });
  });

  it('una clase que cruza el receso queda como una sola celda alta', () => {
    const asignacion = new AsignacionCursoEntity('mat', 'd1', [
      new BloqueHorarioEntity(DiaSemana.VIERNES, 'f4'),
      new BloqueHorarioEntity(DiaSemana.VIERNES, 'f5'),
    ]);

    const filas = filasDeFranja(constructor.construir([asignacion], crearJornada()));

    expect(filas[3].celdas[DiaSemana.VIERNES]).toMatchObject({ tipo: TipoCelda.INICIO, alto: 2 });
    expect(filas[4].celdas[DiaSemana.VIERNES]).toMatchObject({ tipo: TipoCelda.CONTINUACION });
  });
});
