import 'reflect-metadata';
import { type BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  ReemplazarApoderadosDto,
  ReemplazarEstudiantesDto,
} from '../dto/reemplazar-vinculos.dto.js';

const ID = '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b';

describe('Cuerpos de reemplazo (ValidationPipe real)', () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true });
  const mensajes = async (metatype: new () => object, cuerpo: unknown): Promise<string[]> => {
    try {
      await pipe.transform(cuerpo, { type: 'body', metatype });
      return [];
    } catch (error) {
      const { message } = (error as BadRequestException).getResponse() as {
        message: string | string[];
      };
      return [message].flat();
    }
  };

  it('V1: acepta apoderados existentes y rechaza parentesco inválido', async () => {
    const bueno = { apoderados: [{ apoderadoId: ID, parentesco: 'MADRE', esPrincipal: true }] };
    const malo = { apoderados: [{ apoderadoId: ID, parentesco: 'PRIMO', esPrincipal: true }] };

    expect(await mensajes(ReemplazarApoderadosDto, bueno)).toEqual([]);
    expect(await mensajes(ReemplazarApoderadosDto, malo)).toEqual(
      expect.arrayContaining([expect.stringContaining('El parentesco no es válido')]),
    );
  });

  it('V2: un cuerpo sin la lista de estudiantes se rechaza, y una lista vacía se acepta', async () => {
    expect((await mensajes(ReemplazarEstudiantesDto, {})).length).toBeGreaterThan(0);
    expect(await mensajes(ReemplazarEstudiantesDto, { estudiantes: [] })).toEqual([]);
  });

  it('V2: un estudiante nuevo exige género', async () => {
    const sinGenero = {
      estudiantes: [
        {
          nuevo: {
            nombres: 'Ana',
            apellidoPaterno: 'Pérez',
            dni: '71234568',
            fechaNacimiento: '2012-03-01',
            genero: '',
          },
          parentesco: 'MADRE',
          esPrincipal: true,
        },
      ],
    };

    expect(await mensajes(ReemplazarEstudiantesDto, sinGenero)).toEqual(
      expect.arrayContaining([expect.stringContaining('El género es obligatorio')]),
    );
  });
});
