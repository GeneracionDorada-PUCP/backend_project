import { NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

/** Qué espacios se pueden elegir para una clase concreta: activos, que alcancen y que estén libres. */

function escenarioConAulaBase(aulaBaseId: string | null = 'base') {
  const e = crearEscenario();
  e.estructura.secciones[0]!.aulaBase = aulaBaseId
    ? { id: aulaBaseId, nombre: 'Aula 101', capacidad: 35 }
    : null;
  return e;
}

const LUNES = DiaSemana.LUNES;
const ids = (lista: ReadonlyArray<{ id: string }>) => lista.map((e) => e.id);

describe('ConsultaHorarioService.espaciosDisponibles', () => {
  it('ofrece los espacios activos que alcanzan para el aforo y están libres', async () => {
    const e = escenarioConAulaBase();

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(ids(vista.disponibles)).toEqual(['sala', 'lab']);
    expect(vista.aulaBase).toEqual({ id: 'base', nombre: 'Aula 101', capacidad: 35 });
  });

  it('no ofrece los inactivos ni los lista entre los no disponibles', async () => {
    const e = escenarioConAulaBase();

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(ids(vista.disponibles)).not.toContain('cerrada');
    expect(vista.noDisponibles.map((n) => n.espacio.id)).not.toContain('cerrada');
  });

  it('un espacio chico para la sección queda entre los no disponibles, con su motivo', async () => {
    const e = escenarioConAulaBase();

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    const chica = vista.noDisponibles.find((n) => n.espacio.id === 'chica')!;
    expect(chica.motivo.codigo).toBe('CAPACIDAD_INSUFICIENTE');
    expect(chica.motivo.mensaje).toContain('10');
    expect(chica.motivo.mensaje).toContain('30');
  });

  it('un espacio ocupado por otra sección en esas franjas no se ofrece y dice por quién', async () => {
    const e = escenarioConAulaBase();
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'lab', seccionId: 's2', dia: LUNES, franjaId: 'f1' },
    ];

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(ids(vista.disponibles)).toEqual(['sala']);
    const lab = vista.noDisponibles.find((n) => n.espacio.id === 'lab')!;
    expect(lab.motivo).toMatchObject({ codigo: 'OCUPADO', seccionId: 's2' });
    expect(lab.motivo.mensaje).toContain('1° Secundaria B');
  });

  it('basta que esté ocupado en una de las franjas de la clase para no ofrecerlo', async () => {
    const e = escenarioConAulaBase();
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'sala', seccionId: 's2', dia: LUNES, franjaId: 'f2' },
    ];

    const dosHoras = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1', 'f2']);
    const unaHora = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(ids(dosHoras.disponibles)).not.toContain('sala');
    expect(ids(unaHora.disponibles)).toContain('sala');
  });

  it('el aula base de la sección no se repite en las listas: ya es la opción por defecto', async () => {
    const e = escenarioConAulaBase('lab');

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(ids(vista.disponibles)).toEqual(['sala']);
    expect(vista.noDisponibles.map((n) => n.espacio.id)).not.toContain('lab');
  });

  it('avisa cuando el aula base de la sección la ocupa otra sección en esas franjas', async () => {
    const e = escenarioConAulaBase();
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'base', seccionId: 's2', dia: LUNES, franjaId: 'f1' },
    ];

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(vista.aulaBaseOcupada).toMatchObject({ seccionId: 's2' });
    expect(vista.aulaBaseOcupada?.mensaje).toContain('1° Secundaria B');
  });

  it('con el aula base libre no avisa nada', async () => {
    const e = escenarioConAulaBase();

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(vista.aulaBaseOcupada).toBeNull();
  });

  it('no necesita la jornada ni el horario: responde aunque el año no tenga jornada', async () => {
    const e = escenarioConAulaBase();
    e.jornadas.jornadas.clear();

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(ids(vista.disponibles)).toEqual(['sala', 'lab']);
  });

  it('solo pide la lista de secciones cuando hay que decir quién ocupa un espacio', async () => {
    const e = escenarioConAulaBase();

    await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);
    expect(e.estructura.listados).toBe(0);

    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'lab', seccionId: 's2', dia: LUNES, franjaId: 'f1' },
    ];
    await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);
    expect(e.estructura.listados).toBe(1);
  });

  it('una sección sin aula base devuelve aulaBase null', async () => {
    const e = escenarioConAulaBase(null);

    const vista = await e.consulta.espaciosDisponibles('s1', LUNES, ['f1']);

    expect(vista.aulaBase).toBeNull();
  });

  it('una sección inexistente responde 404', async () => {
    const e = escenarioConAulaBase();

    await expect(e.consulta.espaciosDisponibles('nada', LUNES, ['f1'])).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
