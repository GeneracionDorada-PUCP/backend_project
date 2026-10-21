import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import {
  MAX_DURACION_HORA_MIN,
  MAX_DURACION_RECESO_MIN,
  MAX_HORAS_PEDAGOGICAS,
} from '../../dominio/modelo/configuracion-horario.constants.js';
import { GuardarConfiguracionHorarioDto } from '../dto/guardar-configuracion-horario.dto.js';

const VALIDO = {
  horaInicio: '08:00',
  duracionHoraMin: 45,
  cantidadHoras: 8,
  recesos: [{ despuesDeHora: 4, duracionMin: 30 }],
};

async function mensajesDe(cuerpo: unknown): Promise<string[]> {
  const dto = plainToInstance(GuardarConfiguracionHorarioDto, cuerpo);
  const errores = await validate(dto);
  return errores.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...(error.children ?? []).flatMap((hijo) =>
      (hijo.children ?? []).flatMap((nieto) => Object.values(nieto.constraints ?? {})),
    ),
  ]);
}

describe('GuardarConfiguracionHorarioDto', () => {
  it('acepta una jornada válida', async () => {
    expect(await mensajesDe(VALIDO)).toEqual([]);
  });

  it('acepta una jornada sin recesos', async () => {
    expect(await mensajesDe({ ...VALIDO, recesos: [] })).toEqual([]);
  });

  it('acepta los valores en el máximo permitido', async () => {
    const mensajes = await mensajesDe({
      horaInicio: '00:00',
      duracionHoraMin: MAX_DURACION_HORA_MIN,
      cantidadHoras: MAX_HORAS_PEDAGOGICAS,
      recesos: [{ despuesDeHora: MAX_HORAS_PEDAGOGICAS - 1, duracionMin: MAX_DURACION_RECESO_MIN }],
    });

    expect(mensajes).toEqual([]);
  });

  it('rechaza más horas pedagógicas que el máximo', async () => {
    const mensajes = await mensajesDe({ ...VALIDO, cantidadHoras: MAX_HORAS_PEDAGOGICAS + 1 });

    expect(mensajes).toContain(
      `La cantidad de horas pedagógicas no puede superar ${MAX_HORAS_PEDAGOGICAS}.`,
    );
  });

  it('rechaza una hora pedagógica más larga que el máximo', async () => {
    const mensajes = await mensajesDe({ ...VALIDO, duracionHoraMin: MAX_DURACION_HORA_MIN + 1 });

    expect(mensajes).toContain(
      `La duración de la hora pedagógica no puede superar los ${MAX_DURACION_HORA_MIN} minutos.`,
    );
  });

  it('rechaza duración o cantidad en cero', async () => {
    const mensajes = await mensajesDe({ ...VALIDO, duracionHoraMin: 0, cantidadHoras: 0 });

    expect(mensajes).toContain('La duración de la hora pedagógica debe ser mayor que 0 minutos.');
    expect(mensajes).toContain('La cantidad de horas pedagógicas debe ser mayor que 0.');
  });

  it('rechaza una hora de inicio con formato inválido', async () => {
    expect(await mensajesDe({ ...VALIDO, horaInicio: '8am' })).toContain(
      'La hora de inicio debe tener el formato HH:mm.',
    );
  });

  it('rechaza más recesos de los que caben en la jornada', async () => {
    const recesos = Array.from({ length: MAX_HORAS_PEDAGOGICAS }, (_, indice) => ({
      despuesDeHora: indice + 1,
      duracionMin: 5,
    }));

    expect(await mensajesDe({ ...VALIDO, recesos })).toContain(
      `No puede haber más de ${MAX_HORAS_PEDAGOGICAS - 1} recesos.`,
    );
  });

  it('rechaza un receso con duración fuera de rango', async () => {
    const mensajes = await mensajesDe({
      ...VALIDO,
      recesos: [{ despuesDeHora: 4, duracionMin: MAX_DURACION_RECESO_MIN + 1 }],
    });

    expect(mensajes).toContain(
      `La duración del receso no puede superar los ${MAX_DURACION_RECESO_MIN} minutos.`,
    );
  });

  it('rechaza que recesos no sea una lista', async () => {
    expect(await mensajesDe({ ...VALIDO, recesos: 'ninguno' })).toContain(
      'recesos debe ser una lista.',
    );
  });
});
