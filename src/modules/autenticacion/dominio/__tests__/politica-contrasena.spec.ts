/**
 * @description Pruebas de la política de contraseña única: la usan el primer acceso, el cambio dentro de
 * la sesión y la recuperación, así que una sola definición decide qué contraseñas se aceptan.
 */
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ContrasenaNueva } from '../politica-contrasena.js';

class DatosDePrueba {
  @ContrasenaNueva()
  nuevaContrasena!: unknown;
}

const OBLIGATORIA = 'La nueva contraseña es obligatoria';
const TEXTO = 'La contraseña debe ser una cadena de texto';
const LONGITUD = 'La contraseña debe tener entre 8 y 72 caracteres';
const COMPOSICION = 'La contraseña debe contener mayúscula, minúscula, número y símbolo';

/** Mensajes con los que la política rechaza un valor; vacío si lo acepta. */
async function mensajesPara(valor: unknown): Promise<string[]> {
  const datos = new DatosDePrueba();
  datos.nuevaContrasena = valor;
  const errores = await validate(datos);
  return errores.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('política de contraseña única', () => {
  it('acepta una contraseña con longitud, mayúscula, minúscula, número y símbolo', async () => {
    expect(await mensajesPara('ClaveSegura2026!')).toEqual([]);
  });

  it('acepta una contraseña de exactamente 72 caracteres', async () => {
    expect(await mensajesPara(`Aa1!${'a'.repeat(68)}`)).toEqual([]);
  });

  it('rechaza una contraseña de menos de 8 caracteres', async () => {
    expect(await mensajesPara('Corta1!')).toEqual([LONGITUD]);
  });

  it('rechaza una contraseña de más de 72 caracteres', async () => {
    expect(await mensajesPara(`Aa1!${'a'.repeat(69)}`)).toEqual([LONGITUD]);
  });

  it.each([
    ['sin mayúscula', 'sinmayuscula1!'],
    ['sin minúscula', 'SINMINUSCULA1!'],
    ['sin número', 'SinNumero!!'],
    ['sin símbolo', 'SinSimbolo123'],
  ])('rechaza una contraseña %s', async (_regla, valor) => {
    expect(await mensajesPara(valor)).toEqual([COMPOSICION]);
  });

  it('rechaza una contraseña vacía con el aviso de que es obligatoria', async () => {
    expect(await mensajesPara('')).toContain(OBLIGATORIA);
  });

  it('rechaza un valor que no es texto', async () => {
    expect(await mensajesPara(12345678)).toContain(TEXTO);
  });
});
