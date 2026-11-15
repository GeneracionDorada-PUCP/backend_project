/**
 * @description Pruebas de la matriz semanal del docente: junta en una sola las clases que dicta en
 * distintas secciones, conserva el alto de las clases de varios bloques y no se rompe con datos raros.
 */
import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../../../armado-horarios/dominio/modelo/dia-semana.js';
import { Jornada } from '../../../../armado-horarios/dominio/modelo/jornada.js';
import type { Franja } from '../../../../armado-horarios/dominio/tipos/horario.types.js';
import type { ClaseDelDocente } from '../../tipos/mi-horario.types.js';
import { ConstructorMiHorario } from '../constructor-mi-horario.js';
import { TipoCelda } from '../../../../armado-horarios/dominio/modelo/tipo-celda.js';
import { TipoFila } from '../../../../armado-horarios/dominio/modelo/tipo-fila.js';

/** Seis franjas de 45 minutos desde las 08:00, con un receso de 30 minutos después de la tercera. */
const FRANJAS: Franja[] = [
  { id: 'f1', orden: 1, horaInicio: '08:00', horaFin: '08:45' },
  { id: 'f2', orden: 2, horaInicio: '08:45', horaFin: '09:30' },
  { id: 'f3', orden: 3, horaInicio: '09:30', horaFin: '10:15' },
  { id: 'f4', orden: 4, horaInicio: '10:45', horaFin: '11:30' },
  { id: 'f5', orden: 5, horaInicio: '11:30', horaFin: '12:15' },
  { id: 'f6', orden: 6, horaInicio: '12:15', horaFin: '13:00' },
];
const JORNADA = new Jornada(FRANJAS, [{ despuesDeHora: 3, duracionMin: 30 }]);

function clase(
  seccionId: string,
  componenteId: string,
  dia: DiaSemana,
  ...franjaIds: string[]
): ClaseDelDocente {
  return { seccionId, componenteId, bloques: franjaIds.map((franjaId) => ({ dia, franjaId })) };
}

function celdaDe(
  matriz: ReturnType<ConstructorMiHorario['construir']>,
  franjaId: string,
  dia: DiaSemana,
) {
  const fila = matriz.filas.find((f) => f.tipo === TipoFila.FRANJA && f.franja.id === franjaId);
  return fila?.tipo === TipoFila.FRANJA ? fila.celdas[dia] : undefined;
}

describe('ConstructorMiHorario', () => {
  const constructor = new ConstructorMiHorario();

  it('sin clases devuelve una fila por franja y por receso, con todas las celdas vacías', () => {
    const matriz = constructor.construir([], JORNADA);

    expect(matriz.filas).toHaveLength(7);
    expect(matriz.filas[3]).toMatchObject({
      tipo: TipoFila.RECESO,
      despuesDeHora: 3,
      duracionMin: 30,
    });
    const filasFranja = matriz.filas.filter((f) => f.tipo === TipoFila.FRANJA);
    expect(filasFranja).toHaveLength(6);
    for (const fila of filasFranja) {
      expect(Object.values(fila.celdas).every((celda) => celda.tipo === TipoCelda.VACIA)).toBe(
        true,
      );
    }
  });

  it('una clase de dos bloques seguidos es un INICIO con alto 2 y una CONTINUACION debajo', () => {
    const matriz = constructor.construir([clase('s1', 'c1', DiaSemana.LUNES, 'f1', 'f2')], JORNADA);

    expect(celdaDe(matriz, 'f1', DiaSemana.LUNES)).toEqual({
      tipo: TipoCelda.INICIO,
      componenteId: 'c1',
      seccionId: 's1',
      alto: 2,
    });
    expect(celdaDe(matriz, 'f2', DiaSemana.LUNES)).toEqual({
      tipo: TipoCelda.CONTINUACION,
      componenteId: 'c1',
      seccionId: 's1',
    });
    expect(celdaDe(matriz, 'f3', DiaSemana.LUNES)).toEqual({ tipo: TipoCelda.VACIA });
  });

  it('una clase que cruza el receso conserva su alto y su continuación al otro lado', () => {
    const matriz = constructor.construir(
      [clase('s1', 'c1', DiaSemana.MARTES, 'f3', 'f4')],
      JORNADA,
    );

    expect(celdaDe(matriz, 'f3', DiaSemana.MARTES)).toMatchObject({
      tipo: TipoCelda.INICIO,
      alto: 2,
    });
    expect(celdaDe(matriz, 'f4', DiaSemana.MARTES)).toMatchObject({
      tipo: TipoCelda.CONTINUACION,
      seccionId: 's1',
    });
  });

  it('junta en una sola matriz las clases de secciones distintas, cada una con su sección', () => {
    const matriz = constructor.construir(
      [
        clase('s1', 'c1', DiaSemana.LUNES, 'f1'),
        clase('s2', 'c1', DiaSemana.LUNES, 'f5', 'f6'),
        clase('s2', 'c1', DiaSemana.JUEVES, 'f2'),
      ],
      JORNADA,
    );

    expect(celdaDe(matriz, 'f1', DiaSemana.LUNES)).toMatchObject({ seccionId: 's1', alto: 1 });
    expect(celdaDe(matriz, 'f5', DiaSemana.LUNES)).toMatchObject({ seccionId: 's2', alto: 2 });
    expect(celdaDe(matriz, 'f2', DiaSemana.JUEVES)).toMatchObject({ seccionId: 's2', alto: 1 });
  });

  it('dos cursos de la misma sección en franjas seguidas no se mezclan en una sola clase', () => {
    const matriz = constructor.construir(
      [clase('s1', 'c1', DiaSemana.LUNES, 'f1'), clase('s1', 'c2', DiaSemana.LUNES, 'f2')],
      JORNADA,
    );

    expect(celdaDe(matriz, 'f1', DiaSemana.LUNES)).toMatchObject({ componenteId: 'c1', alto: 1 });
    expect(celdaDe(matriz, 'f2', DiaSemana.LUNES)).toMatchObject({ componenteId: 'c2', alto: 1 });
  });

  it('si dos clases caen en la misma celda (dato cargado a mano), gana la primera y no lanza', () => {
    const clases = [
      clase('s1', 'c1', DiaSemana.VIERNES, 'f1'),
      clase('s2', 'c2', DiaSemana.VIERNES, 'f1'),
    ];

    const matriz = constructor.construir(clases, JORNADA);

    expect(celdaDe(matriz, 'f1', DiaSemana.VIERNES)).toMatchObject({
      tipo: TipoCelda.INICIO,
      seccionId: 's1',
      componenteId: 'c1',
    });
  });
});
