import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ActualizarEspacioDto } from '../dto/actualizar-espacio.dto.js';
import { CrearEspacioDto } from '../dto/crear-espacio.dto.js';
import { FiltroEspaciosDto } from '../dto/filtro-espacios.dto.js';

const VALIDO = { nombre: 'Sala de música', tipo: 'SALA_DE_MUSICA', capacidad: 25 };

async function propiedadesConError<T extends object>(
  clase: new () => T,
  cuerpo: unknown,
): Promise<string[]> {
  const errores = await validate(plainToInstance(clase, cuerpo));
  return errores.map((e) => e.property);
}

describe('CrearEspacioDto', () => {
  it('acepta el cuerpo mínimo y uno completo', async () => {
    expect(await propiedadesConError(CrearEspacioDto, VALIDO)).toEqual([]);
    expect(
      await propiedadesConError(CrearEspacioDto, { ...VALIDO, descripcion: 'Taller por turnos' }),
    ).toEqual([]);
  });

  it.each([0, 501, 1.5, '25'])('rechaza la capacidad %s', async (capacidad) => {
    expect(await propiedadesConError(CrearEspacioDto, { ...VALIDO, capacidad })).toContain(
      'capacidad',
    );
  });

  it('acepta las capacidades 1 y 500', async () => {
    expect(await propiedadesConError(CrearEspacioDto, { ...VALIDO, capacidad: 1 })).toEqual([]);
    expect(await propiedadesConError(CrearEspacioDto, { ...VALIDO, capacidad: 500 })).toEqual([]);
  });

  it('rechaza un tipo desconocido, un nombre ausente y una descripción de más de 500', async () => {
    expect(await propiedadesConError(CrearEspacioDto, { ...VALIDO, tipo: 'PISCINA' })).toContain(
      'tipo',
    );
    expect(await propiedadesConError(CrearEspacioDto, { tipo: 'AULA', capacidad: 10 })).toContain(
      'nombre',
    );
    expect(
      await propiedadesConError(CrearEspacioDto, { ...VALIDO, descripcion: 'x'.repeat(501) }),
    ).toContain('descripcion');
  });
});

describe('ActualizarEspacioDto', () => {
  it('todos los campos son opcionales, incluso el cuerpo vacío', async () => {
    expect(await propiedadesConError(ActualizarEspacioDto, {})).toEqual([]);
    expect(await propiedadesConError(ActualizarEspacioDto, { capacidad: 30 })).toEqual([]);
  });

  it('valida igual los campos que sí vienen', async () => {
    expect(await propiedadesConError(ActualizarEspacioDto, { capacidad: 501 })).toContain(
      'capacidad',
    );
  });
});

describe('FiltroEspaciosDto', () => {
  it('convierte activo desde el texto y valida el tipo', async () => {
    const filtro = plainToInstance(FiltroEspaciosDto, { activo: 'false', tipo: 'AULA' });

    expect(await validate(filtro)).toEqual([]);
    expect(filtro.activo).toBe(false);
  });

  it('rechaza un activo que no es booleano y un tipo desconocido', async () => {
    expect(await propiedadesConError(FiltroEspaciosDto, { activo: 'quizás' })).toContain('activo');
    expect(await propiedadesConError(FiltroEspaciosDto, { tipo: 'PISCINA' })).toContain('tipo');
  });
});
