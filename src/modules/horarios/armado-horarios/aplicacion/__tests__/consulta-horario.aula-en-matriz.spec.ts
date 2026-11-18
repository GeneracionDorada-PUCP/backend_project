import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { TipoFila } from '../../dominio/modelo/tipo-fila.js';
import type { FilaFranja } from '../../dominio/tipos/matriz.types.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

/** La vista del horario dice el aula de cada clase: la propia o la base de la sección. */

async function celdaLunesPrimeraHora(e: ReturnType<typeof crearEscenario>) {
  const vista = await e.consulta.obtenerMatriz('s1');
  const fila = vista.matriz!.filas.find((f): f is FilaFranja => f.tipo === TipoFila.FRANJA)!;
  return fila.celdas[DiaSemana.LUNES];
}

async function conClaseEnLunes() {
  const e = crearEscenario();
  e.estructura.secciones[0]!.aulaBase = { id: 'base', nombre: 'Aula 101', capacidad: 35 };
  await e.armado.crearBorrador('s1');
  await e.armado.colocarClase('s1', {
    componenteId: 'mat',
    docenteId: 'd1',
    dia: DiaSemana.LUNES,
    franjaIds: ['f1'],
  });
  return e;
}

describe('ConsultaHorarioService.obtenerMatriz: aula de la clase', () => {
  it('una clase sin espacio propio muestra el aula base de la sección', async () => {
    const e = await conClaseEnLunes();

    expect(await celdaLunesPrimeraHora(e)).toMatchObject({
      espacio: { id: 'base', nombre: 'Aula 101', origen: 'AULA_BASE' },
    });
  });

  it('cambiar el aula base se refleja en las clases que la heredan', async () => {
    const e = await conClaseEnLunes();
    e.estructura.secciones[0]!.aulaBase = { id: 'nueva', nombre: 'Aula 202', capacidad: 35 };

    expect(await celdaLunesPrimeraHora(e)).toMatchObject({
      espacio: { id: 'nueva', nombre: 'Aula 202', origen: 'AULA_BASE' },
    });
  });

  it('una clase con espacio propio muestra ese espacio', async () => {
    const e = await conClaseEnLunes();
    await e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1'], 'sala');

    expect(await celdaLunesPrimeraHora(e)).toMatchObject({
      espacio: { id: 'sala', origen: 'PROPIA' },
    });
  });

  it('los nombres de los espacios propios se leen en una sola consulta', async () => {
    const e = await conClaseEnLunes();
    await e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1'], 'sala');
    await e.armado.colocarClase('s1', {
      componenteId: 'com',
      docenteId: 'd2',
      dia: DiaSemana.MARTES,
      franjaIds: ['f1'],
      espacioId: 'lab',
    });
    e.espacios.lecturasUnitarias = 0;
    e.espacios.lecturasPorLote = 0;

    await e.consulta.obtenerMatriz('s1');

    expect(e.espacios.lecturasPorLote).toBe(1);
    expect(e.espacios.lecturasUnitarias).toBe(0);
  });
});
