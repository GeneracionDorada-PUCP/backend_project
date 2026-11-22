/**
 * @description Pruebas del aula en la matriz del docente: cada clase muestra su espacio propio o, si no
 * lo tiene, el aula base de su sección.
 */
import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../../../armado-horarios/dominio/modelo/dia-semana.js';
import { Jornada } from '../../../../armado-horarios/dominio/modelo/jornada.js';
import { TipoFila } from '../../../../armado-horarios/dominio/modelo/tipo-fila.js';
import type { ClaseDelDocente } from '../../tipos/mi-horario.types.js';
import { ConstructorMiHorario } from '../constructor-mi-horario.js';

const JORNADA = new Jornada(
  [
    { id: 'f1', orden: 1, horaInicio: '08:00', horaFin: '08:45' },
    { id: 'f2', orden: 2, horaInicio: '08:45', horaFin: '09:30' },
  ],
  [],
);

function celda(matriz: ReturnType<ConstructorMiHorario['construir']>, franjaId: string) {
  const fila = matriz.filas.find((f) => f.tipo === TipoFila.FRANJA && f.franja.id === franjaId);
  return fila?.tipo === TipoFila.FRANJA ? fila.celdas[DiaSemana.LUNES] : undefined;
}

const constructor = new ConstructorMiHorario();

describe('ConstructorMiHorario: aula de cada clase', () => {
  it('una clase sin espacio propio muestra el aula base de su sección', () => {
    const clases: ClaseDelDocente[] = [
      {
        seccionId: 's1',
        componenteId: 'mat',
        aulaBase: { id: 'base', nombre: 'Aula 101' },
        bloques: [{ dia: DiaSemana.LUNES, franjaId: 'f1' }],
      },
    ];

    expect(celda(constructor.construir(clases, JORNADA), 'f1')).toMatchObject({
      espacio: { id: 'base', nombre: 'Aula 101', origen: 'AULA_BASE' },
    });
  });

  it('un bloque con espacio propio muestra ese espacio', () => {
    const clases: ClaseDelDocente[] = [
      {
        seccionId: 's1',
        componenteId: 'mat',
        aulaBase: { id: 'base', nombre: 'Aula 101' },
        bloques: [
          { dia: DiaSemana.LUNES, franjaId: 'f1', espacio: { id: 'lab', nombre: 'Laboratorio' } },
        ],
      },
    ];

    expect(celda(constructor.construir(clases, JORNADA), 'f1')).toMatchObject({
      espacio: { id: 'lab', nombre: 'Laboratorio', origen: 'PROPIA' },
    });
  });

  it('sin espacio propio ni aula base la celda no trae aula', () => {
    const clases: ClaseDelDocente[] = [
      {
        seccionId: 's1',
        componenteId: 'mat',
        bloques: [{ dia: DiaSemana.LUNES, franjaId: 'f1' }],
      },
    ];

    expect(celda(constructor.construir(clases, JORNADA), 'f1')).not.toHaveProperty('espacio');
  });
});
