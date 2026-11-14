import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { RecuperarContrasenaDto } from '../dto/recuperar-contrasena.dto.js';
import { RestablecerContrasenaDto } from '../dto/restablecer-contrasena.dto.js';
import { ValidarEnlaceDto } from '../dto/validar-enlace.dto.js';

async function mensajesDe<T extends object>(
  clase: new () => T,
  cuerpo: unknown,
): Promise<string[]> {
  const errores = await validate(plainToInstance(clase, cuerpo) as object);
  return errores.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('RecuperarContrasenaDto', () => {
  it('acepta un correo válido', async () => {
    expect(
      await mensajesDe(RecuperarContrasenaDto, { correoAcceso: 'ana@colegio.edu.pe' }),
    ).toEqual([]);
  });

  it.each([
    ['ausente', undefined],
    ['vacío', ''],
  ])('rechaza un correo %s como obligatorio', async (_caso, valor) => {
    const mensajes = await mensajesDe(RecuperarContrasenaDto, { correoAcceso: valor });

    expect(mensajes).toContain('El correo de acceso es obligatorio');
  });

  it('rechaza un texto que no es un correo', async () => {
    const mensajes = await mensajesDe(RecuperarContrasenaDto, { correoAcceso: 'no-es-correo' });

    expect(mensajes).toContain('El correo de acceso debe ser un email válido');
  });

  it('rechaza un correo de más de 150 caracteres', async () => {
    const mensajes = await mensajesDe(RecuperarContrasenaDto, {
      correoAcceso: `${'a'.repeat(145)}@colegio.edu.pe`,
    });

    expect(mensajes).toContain('El correo de acceso no puede superar los 150 caracteres');
  });
});

describe('ValidarEnlaceDto', () => {
  it('acepta un token', async () => {
    expect(await mensajesDe(ValidarEnlaceDto, { token: 'abc123' })).toEqual([]);
  });

  it.each([
    ['ausente', undefined],
    ['vacío', ''],
  ])('rechaza un token %s', async (_caso, valor) => {
    const mensajes = await mensajesDe(ValidarEnlaceDto, { token: valor });

    expect(mensajes).toContain('El enlace no es válido');
  });

  it('rechaza un token desproporcionado', async () => {
    const mensajes = await mensajesDe(ValidarEnlaceDto, { token: 'a'.repeat(201) });

    expect(mensajes).toContain('El enlace no es válido');
  });
});

describe('RestablecerContrasenaDto', () => {
  const VALIDO = { token: 'abc123', nuevaContrasena: 'ClaveNueva2026!' };

  it('acepta el token y una contraseña que cumple la política', async () => {
    expect(await mensajesDe(RestablecerContrasenaDto, VALIDO)).toEqual([]);
  });

  it('aplica la política de contraseña a la nueva', async () => {
    const mensajes = await mensajesDe(RestablecerContrasenaDto, {
      ...VALIDO,
      nuevaContrasena: 'sinmayuscula1!',
    });

    expect(mensajes).toContain(
      'La contraseña debe contener mayúscula, minúscula, número y símbolo',
    );
  });

  it('exige el token', async () => {
    const mensajes = await mensajesDe(RestablecerContrasenaDto, { ...VALIDO, token: '' });

    expect(mensajes).toContain('El enlace no es válido');
  });
});
