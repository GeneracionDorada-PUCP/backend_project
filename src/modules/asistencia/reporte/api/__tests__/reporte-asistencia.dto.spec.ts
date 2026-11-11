import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ConsultarReporteDto } from '../dto/consultar-reporte.dto.js';

const MENSAJE = 'periodoId debe ser un UUID o el valor anio.';

function aplanar(errores: ValidationError[]): string[] {
  return errores.flatMap((error) => Object.values(error.constraints ?? {}));
}

async function mensajesDe(cuerpo: unknown) {
  return aplanar(await validate(plainToInstance(ConsultarReporteDto, cuerpo)));
}

describe('ConsultarReporteDto', () => {
  it('acepta que no venga el periodo', async () => {
    expect(await mensajesDe({})).toEqual([]);
  });

  it('acepta el id de un periodo', async () => {
    expect(await mensajesDe({ periodoId: '0b8a4c3e-6f1d-4a52-9d0e-1c2f3a4b5c6d' })).toEqual([]);
  });

  it('acepta el valor especial anio para todo el año', async () => {
    expect(await mensajesDe({ periodoId: 'anio' })).toEqual([]);
  });

  it.each(['abc', 'Anio', 'todo', '', '123'])(
    'rechaza %j con el mensaje en español',
    async (valor) => {
      expect(await mensajesDe({ periodoId: valor })).toEqual([MENSAJE]);
    },
  );
});
