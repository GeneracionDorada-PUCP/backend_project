import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CambiarContrasenaDto } from '../dto/cambiar-contrasena.dto.js';

const VALIDO = { contrasenaActual: 'ClaveActual2026!', nuevaContrasena: 'ClaveNueva2026!' };

async function mensajesDe(cuerpo: unknown): Promise<string[]> {
  const errores = await validate(plainToInstance(CambiarContrasenaDto, cuerpo));
  return errores.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('CambiarContrasenaDto', () => {
  it('acepta la contraseña actual y una nueva que cumple la política', async () => {
    expect(await mensajesDe(VALIDO)).toEqual([]);
  });

  it.each([
    ['ausente', undefined],
    ['vacía', ''],
  ])('rechaza la contraseña actual %s con un error de validación', async (_caso, valor) => {
    const mensajes = await mensajesDe({ ...VALIDO, contrasenaActual: valor });

    expect(mensajes).toContain('La contraseña actual es obligatoria');
  });

  it('rechaza una contraseña actual de más de 72 caracteres', async () => {
    const mensajes = await mensajesDe({ ...VALIDO, contrasenaActual: 'a'.repeat(73) });

    expect(mensajes).toContain('La contraseña actual no puede superar los 72 caracteres');
  });

  it('aplica la política de contraseña a la nueva', async () => {
    const mensajes = await mensajesDe({ ...VALIDO, nuevaContrasena: 'sinmayuscula1!' });

    expect(mensajes).toContain(
      'La contraseña debe contener mayúscula, minúscula, número y símbolo',
    );
  });
});
