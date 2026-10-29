import 'reflect-metadata';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ConsultarAsistenciaDto } from '../dto/consultar-asistencia.dto.js';
import { CorregirAsistenciaDto } from '../dto/corregir-asistencia.dto.js';
import { RegistrarAsistenciaDto } from '../dto/registrar-asistencia.dto.js';

const MATRICULA_A = '0b8a4c3e-6f1d-4a52-9d0e-1c2f3a4b5c6d';
const MATRICULA_B = '7e5d2a90-3b41-4c68-8f17-9a0b1c2d3e4f';

function matricula(indice: number): string {
  return `00000000-0000-4000-8000-${String(indice).padStart(12, '0')}`;
}

function aplanar(errores: ValidationError[]): string[] {
  return errores.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...aplanar(error.children ?? []),
  ]);
}

async function mensajesDe<T extends object>(clase: ClassConstructor<T>, cuerpo: unknown) {
  return aplanar(await validate(plainToInstance(clase, cuerpo)));
}

describe('ConsultarAsistenciaDto', () => {
  it('acepta que no venga la fecha', async () => {
    expect(await mensajesDe(ConsultarAsistenciaDto, {})).toEqual([]);
  });

  it('acepta una fecha real', async () => {
    expect(await mensajesDe(ConsultarAsistenciaDto, { fecha: '2026-10-27' })).toEqual([]);
  });

  const FORMATO = 'La fecha debe tener el formato AAAA-MM-DD.';
  const EXISTENCIA = 'La fecha debe existir en el calendario.';

  // Cada motivo se informa una sola vez, con su propio mensaje.
  it.each([
    ['2026-02-30', [EXISTENCIA]],
    ['26-10-2026', [FORMATO, EXISTENCIA]],
    ['2026-10-27T10:00:00Z', [FORMATO]],
    ['ayer', [FORMATO, EXISTENCIA]],
  ])('rechaza la fecha %s', async (fecha, esperados) => {
    const mensajes = await mensajesDe(ConsultarAsistenciaDto, { fecha });

    expect([...mensajes].sort()).toEqual([...esperados].sort());
  });
});

describe('RegistrarAsistenciaDto', () => {
  const registro = { matriculaId: MATRICULA_A, estado: 'PRESENTE' };

  it('acepta un registro válido', async () => {
    expect(await mensajesDe(RegistrarAsistenciaDto, { registros: [registro] })).toEqual([]);
  });

  it.each(['PRESENTE', 'TARDANZA', 'AUSENTE'])('acepta el estado %s', async (estado) => {
    const mensajes = await mensajesDe(RegistrarAsistenciaDto, {
      registros: [{ ...registro, estado }],
    });

    expect(mensajes).toEqual([]);
  });

  it('acepta 200 registros', async () => {
    const registros = Array.from({ length: 200 }, (_, i) => ({
      ...registro,
      matriculaId: matricula(i),
    }));

    expect(await mensajesDe(RegistrarAsistenciaDto, { registros })).toEqual([]);
  });

  it('rechaza 201 registros', async () => {
    const registros = Array.from({ length: 201 }, (_, i) => ({
      ...registro,
      matriculaId: matricula(i),
    }));

    expect(await mensajesDe(RegistrarAsistenciaDto, { registros })).toContain(
      'No se pueden enviar más de 200 alumnos a la vez.',
    );
  });

  it('rechaza un cuerpo sin la lista', async () => {
    expect(await mensajesDe(RegistrarAsistenciaDto, {})).toContain('registros debe ser una lista.');
  });

  it('rechaza un estado inválido', async () => {
    const mensajes = await mensajesDe(RegistrarAsistenciaDto, {
      registros: [{ ...registro, estado: 'FALTA' }],
    });

    expect(mensajes).toContain('El estado debe ser PRESENTE, TARDANZA o AUSENTE.');
  });

  it('rechaza un registro sin estado', async () => {
    const mensajes = await mensajesDe(RegistrarAsistenciaDto, {
      registros: [{ matriculaId: MATRICULA_A }],
    });

    expect(mensajes).toContain('El estado debe ser PRESENTE, TARDANZA o AUSENTE.');
  });

  it('rechaza una matrícula que no es UUID', async () => {
    const mensajes = await mensajesDe(RegistrarAsistenciaDto, {
      registros: [{ ...registro, matriculaId: 'abc' }],
    });

    expect(mensajes).toContain('matriculaId debe ser un UUID.');
  });

  it('acepta una observación de 500 caracteres, nula o ausente', async () => {
    const registros = [
      { ...registro, observacion: 'a'.repeat(500) },
      { ...registro, matriculaId: MATRICULA_B, observacion: null },
    ];

    expect(await mensajesDe(RegistrarAsistenciaDto, { registros })).toEqual([]);
  });

  it('rechaza una observación de 501 caracteres', async () => {
    const mensajes = await mensajesDe(RegistrarAsistenciaDto, {
      registros: [{ ...registro, observacion: 'a'.repeat(501) }],
    });

    expect(mensajes).toContain('La observación no puede superar los 500 caracteres.');
  });

  it('rechaza un alumno repetido en la lista', async () => {
    const mensajes = await mensajesDe(RegistrarAsistenciaDto, {
      registros: [registro, { ...registro, estado: 'AUSENTE' }],
    });

    expect(mensajes).toContain('No se puede repetir un alumno en la lista.');
  });
});

describe('CorregirAsistenciaDto', () => {
  it('acepta un cambio solo con la matrícula y el estado', async () => {
    const cambios = [{ matriculaId: MATRICULA_A, estado: 'AUSENTE' }];

    expect(await mensajesDe(CorregirAsistenciaDto, { cambios })).toEqual([]);
  });

  it('acepta un cambio solo con la observación', async () => {
    const cambios = [{ matriculaId: MATRICULA_A, observacion: 'Llegó con permiso' }];

    expect(await mensajesDe(CorregirAsistenciaDto, { cambios })).toEqual([]);
  });

  it('acepta 200 cambios y rechaza 201', async () => {
    const crear = (cantidad: number) =>
      Array.from({ length: cantidad }, (_, i) => ({
        matriculaId: matricula(i),
        estado: 'PRESENTE',
      }));

    expect(await mensajesDe(CorregirAsistenciaDto, { cambios: crear(200) })).toEqual([]);
    expect(await mensajesDe(CorregirAsistenciaDto, { cambios: crear(201) })).toContain(
      'No se pueden enviar más de 200 alumnos a la vez.',
    );
  });

  it('rechaza un estado inválido', async () => {
    const mensajes = await mensajesDe(CorregirAsistenciaDto, {
      cambios: [{ matriculaId: MATRICULA_A, estado: 'FALTA' }],
    });

    expect(mensajes).toContain('El estado debe ser PRESENTE, TARDANZA o AUSENTE.');
  });

  it('rechaza un estado nulo en un cambio', async () => {
    const mensajes = await mensajesDe(CorregirAsistenciaDto, {
      cambios: [{ matriculaId: MATRICULA_A, estado: null }],
    });

    expect(mensajes).toEqual(['El estado debe ser PRESENTE, TARDANZA o AUSENTE.']);
  });

  it('rechaza una observación de 501 caracteres', async () => {
    const mensajes = await mensajesDe(CorregirAsistenciaDto, {
      cambios: [{ matriculaId: MATRICULA_A, observacion: 'a'.repeat(501) }],
    });

    expect(mensajes).toContain('La observación no puede superar los 500 caracteres.');
  });

  it('rechaza una matrícula que no es UUID', async () => {
    const mensajes = await mensajesDe(CorregirAsistenciaDto, {
      cambios: [{ matriculaId: '123', estado: 'PRESENTE' }],
    });

    expect(mensajes).toContain('matriculaId debe ser un UUID.');
  });

  it('rechaza un alumno repetido en los cambios', async () => {
    const mensajes = await mensajesDe(CorregirAsistenciaDto, {
      cambios: [
        { matriculaId: MATRICULA_A, estado: 'PRESENTE' },
        { matriculaId: MATRICULA_A, observacion: 'x' },
      ],
    });

    expect(mensajes).toContain('No se puede repetir un alumno en la lista.');
  });
});
