/**
 * @description Pruebas del DTO de generación de credenciales de una persona: solo admite los roles de
 * ese flujo (Docente y Apoderado); los demás se asignan por sus propios flujos.
 */
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { GenerarCredencialesPersonaDto } from '../dto/generar-credenciales-persona.dto.js';

const VALIDO = {
  personaId: '123e4567-e89b-42d3-a456-426614174000',
  correoAcceso: 'docente.garcia@colegio.edu.pe',
};

async function mensajesDe(cuerpo: unknown): Promise<string[]> {
  const errores = await validate(plainToInstance(GenerarCredencialesPersonaDto, cuerpo));
  return errores.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('GenerarCredencialesPersonaDto', () => {
  it.each([Rol.DOCENTE, Rol.APODERADO])('CA-11: acepta el rol %s', async (rol) => {
    expect(await mensajesDe({ ...VALIDO, rol })).toEqual([]);
  });

  it.each([Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.TUTOR, Rol.ESTUDIANTE])(
    'CA-11: rechaza el rol %s',
    async (rol) => {
      expect(await mensajesDe({ ...VALIDO, rol })).toContain('El rol especificado no es válido');
    },
  );
});
