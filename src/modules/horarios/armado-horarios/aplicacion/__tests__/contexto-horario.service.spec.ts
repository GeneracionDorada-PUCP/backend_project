import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Jornada } from '../../dominio/modelo/jornada.js';
import { ContextoHorarioService } from '../contexto-horario.service.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

/** Una lectura que no termina hasta que la prueba lo decide. */
function lecturaPendiente<T>(valor: T, liberadores: Array<() => void>): Promise<T> {
  return new Promise<T>((resolver) => liberadores.push(() => resolver(valor)));
}

function crearServicio() {
  const escenario = crearEscenario();
  const { horarios, jornadas, estructura } = escenario;
  return { ...escenario, servicio: new ContextoHorarioService(horarios, jornadas, estructura) };
}

describe('ContextoHorarioService.cargar', () => {
  it('pide los cursos del grado de la sección para el año de la sección', async () => {
    const { servicio, estructura } = crearServicio();
    const pedirCursos = vi.spyOn(estructura, 'cursosDelGrado');

    await servicio.cargar('s1');

    expect(pedirCursos).toHaveBeenCalledWith('g1', 'a1');
  });

  it('pide la jornada, el horario y los cursos a la vez, sin esperar a que termine uno', async () => {
    const { servicio, horarios, jornadas, estructura } = crearServicio();
    const liberadores: Array<() => void> = [];
    const jornada = jornadas.jornadas.get('a1') as Jornada;
    const pedirJornada = vi
      .spyOn(jornadas, 'obtenerPorAnio')
      .mockImplementation(() => lecturaPendiente<Jornada | null>(jornada, liberadores));
    const pedirHorario = vi
      .spyOn(horarios, 'buscarPorSeccion')
      .mockImplementation(() => lecturaPendiente(null, liberadores));
    const pedirCursos = vi
      .spyOn(estructura, 'cursosDelGrado')
      .mockImplementation(() => lecturaPendiente([], liberadores));

    const carga = servicio.cargar('s1');
    await vi.waitFor(() => {
      expect(pedirJornada).toHaveBeenCalledTimes(1);
      expect(pedirHorario).toHaveBeenCalledTimes(1);
      expect(pedirCursos).toHaveBeenCalledTimes(1);
    });
    liberadores.forEach((liberar) => liberar());

    await expect(carga).resolves.toMatchObject({ horario: null, cursos: [] });
  });

  it('devuelve la sección, el horario, la jornada y los cursos del grado', async () => {
    const { servicio, armado } = crearServicio();
    await armado.crearBorrador('s1');

    const contexto = await servicio.cargar('s1');

    expect(contexto.seccion.id).toBe('s1');
    expect(contexto.horario?.seccionId).toBe('s1');
    expect(contexto.jornada.franjas).toHaveLength(8);
    expect(contexto.cursos.map((curso) => curso.componenteId)).toEqual(['mat', 'com']);
  });

  it('rechaza una sección que no existe', async () => {
    const { servicio } = crearServicio();

    await expect(servicio.cargar('nada')).rejects.toThrow(
      new NotFoundException("La sección 'nada' no existe"),
    );
  });

  it('rechaza un año sin jornada configurada', async () => {
    const { servicio, jornadas } = crearServicio();
    jornadas.jornadas.clear();

    await expect(servicio.cargar('s1')).rejects.toThrow(
      new ConflictException(
        'El año escolar aún no tiene la jornada configurada. Pida al Director que la configure.',
      ),
    );
  });

  it('si falla una de las lecturas la carga falla con ese mismo error', async () => {
    const { servicio, horarios } = crearServicio();
    vi.spyOn(horarios, 'buscarPorSeccion').mockRejectedValue(new Error('base caída'));

    await expect(servicio.cargar('s1')).rejects.toThrow('base caída');
  });
});
