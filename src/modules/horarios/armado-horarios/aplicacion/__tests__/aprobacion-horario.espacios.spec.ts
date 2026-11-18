import { ConflictException, HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CodigoErrorHorario } from '../../dominio/errores/codigo-error-horario.js';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

/** Un horario solo se aprueba si cada clase tiene aula: su espacio propio o el aula base de su sección. */

const AHORA = new Date('2026-10-18T10:00:00Z');

async function capturar(promesa: Promise<unknown>): Promise<HttpException> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof HttpException) {
      return error;
    }
    throw error;
  }
  throw new Error('Se esperaba una excepción');
}

async function horarioCompleto(conAulaBase: boolean) {
  const e = crearEscenario();
  e.estructura.secciones[0]!.aulaBase = conAulaBase
    ? { id: 'base', nombre: 'Aula 101', capacidad: 35 }
    : null;
  await e.armado.crearBorrador('s1');
  await e.armado.colocarClase('s1', {
    componenteId: 'mat',
    docenteId: 'd1',
    dia: DiaSemana.LUNES,
    franjaIds: ['f1', 'f2'],
  });
  await e.armado.colocarClase('s1', {
    componenteId: 'com',
    docenteId: 'd2',
    dia: DiaSemana.MARTES,
    franjaIds: ['f1'],
  });
  return e;
}

describe('AprobacionHorarioService.aprobar: aula de cada clase', () => {
  it('con aula base en la sección aprueba aunque ninguna clase tenga espacio propio', async () => {
    const e = await horarioCompleto(true);

    await e.aprobacion.aprobar('s1', 'admin1', AHORA);

    expect(e.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.PUBLICADO);
  });

  it('sin aula base y sin espacio propio en alguna clase, rechaza y lista las clases sin aula', async () => {
    const e = await horarioCompleto(false);

    const error = await capturar(e.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect(error).toBeInstanceOf(ConflictException);
    const cuerpo = error.getResponse() as { codigo: string; detalle: unknown[] };
    expect(cuerpo.codigo).toBe(CodigoErrorHorario.HORARIO_SIN_AULA);
    expect(cuerpo.detalle).toEqual([
      { componenteId: 'mat', dia: DiaSemana.LUNES, franjaIds: ['f1', 'f2'] },
      { componenteId: 'com', dia: DiaSemana.MARTES, franjaIds: ['f1'] },
    ]);
    expect(e.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.BORRADOR);
  });

  it('sin aula base pero con espacio propio en todas las clases, aprueba', async () => {
    const e = await horarioCompleto(false);
    await e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1', 'f2'], 'sala');
    await e.armado.cambiarEspacioClase('s1', DiaSemana.MARTES, ['f1'], 'lab');

    await e.aprobacion.aprobar('s1', 'admin1', AHORA);

    expect(e.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.PUBLICADO);
  });

  it('solo lista las clases que de verdad no tienen aula', async () => {
    const e = await horarioCompleto(false);
    await e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1', 'f2'], 'sala');

    const error = await capturar(e.aprobacion.aprobar('s1', 'admin1', AHORA));

    const cuerpo = error.getResponse() as { detalle: Array<{ componenteId: string }> };
    expect(cuerpo.detalle.map((d) => d.componenteId)).toEqual(['com']);
  });

  it('vuelve a revisar los choques de espacio antes de aprobar', async () => {
    const e = await horarioCompleto(true);
    // Otra sección pasó a ocupar el aula base de 1.º A el lunes a la 1.ª hora después de armarlo
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'base', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    const error = await capturar(e.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect((error.getResponse() as { codigo: string }).codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(e.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.BORRADOR);
  });

  it('un horario incompleto sigue rechazándose por incompleto antes que por el aula', async () => {
    const e = crearEscenario();
    e.estructura.secciones[0]!.aulaBase = null;
    await e.armado.crearBorrador('s1');

    const error = await capturar(e.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect((error.getResponse() as { codigo: string }).codigo).toBe('HORARIO_INCOMPLETO');
  });
});
