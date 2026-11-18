import { describe, expect, it } from 'vitest';
import { AsignacionCursoEntity } from '../../modelo/asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../../modelo/bloque-horario.entity.js';
import { ConstructorMatriz } from '../constructor-matriz.js';
import { DiaSemana } from '../../modelo/dia-semana.js';
import { Jornada } from '../../modelo/jornada.js';
import type { FilaFranja } from '../../tipos/matriz.types.js';
import { TipoFila } from '../../modelo/tipo-fila.js';

const jornada = new Jornada(
  [
    { id: 'f1', orden: 1, horaInicio: '08:00', horaFin: '08:45' },
    { id: 'f2', orden: 2, horaInicio: '08:45', horaFin: '09:30' },
  ],
  [],
);

const NOMBRES = new Map([['lab', 'Laboratorio de Ciencias']]);
const AULA_BASE = { id: 'base', nombre: 'Aula 101', capacidad: 30 };

function celdaLunes(matriz: ReturnType<ConstructorMatriz['construir']>, indiceFranja: number) {
  const filas = matriz.filas.filter((fila): fila is FilaFranja => fila.tipo === TipoFila.FRANJA);
  return filas[indiceFranja]!.celdas[DiaSemana.LUNES];
}

function claseConEspacios(...espacios: Array<string | null>) {
  return new AsignacionCursoEntity(
    'mat',
    'd1',
    espacios.map(
      (espacioId, i) => new BloqueHorarioEntity(DiaSemana.LUNES, `f${i + 1}`, undefined, espacioId),
    ),
  );
}

describe('ConstructorMatriz: aula de cada clase', () => {
  const constructor = new ConstructorMatriz();

  it('una clase sin espacio propio muestra el aula base de la sección', () => {
    const matriz = constructor.construir([claseConEspacios(null, null)], jornada, {
      aulaBase: AULA_BASE,
      nombresEspacios: NOMBRES,
    });

    const esperado = { id: 'base', nombre: 'Aula 101', origen: 'AULA_BASE' };
    expect(celdaLunes(matriz, 0)).toMatchObject({ espacio: esperado });
    expect(celdaLunes(matriz, 1)).toMatchObject({ espacio: esperado });
  });

  it('una clase con espacio propio muestra ese espacio, no el aula base', () => {
    const matriz = constructor.construir([claseConEspacios('lab', 'lab')], jornada, {
      aulaBase: AULA_BASE,
      nombresEspacios: NOMBRES,
    });

    expect(celdaLunes(matriz, 0)).toMatchObject({
      espacio: { id: 'lab', nombre: 'Laboratorio de Ciencias', origen: 'PROPIA' },
    });
  });

  it('una clase sin espacio propio y sin aula base no trae espacio', () => {
    const matriz = constructor.construir([claseConEspacios(null)], jornada, {
      aulaBase: null,
      nombresEspacios: NOMBRES,
    });

    expect(celdaLunes(matriz, 0)).not.toHaveProperty('espacio');
  });

  it('sin datos de espacios la matriz queda como antes', () => {
    const matriz = constructor.construir([claseConEspacios(null)], jornada);

    expect(celdaLunes(matriz, 0)).not.toHaveProperty('espacio');
  });
});
