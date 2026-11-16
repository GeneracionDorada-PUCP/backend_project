import { BadRequestException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ThrottlerGuard } from '@nestjs/throttler';
import { describe, expect, it, vi } from 'vitest';
import {
  LIMITE_RESTABLECIMIENTOS_POR_IP,
  LIMITE_SOLICITUDES_POR_IP,
  VENTANA_LIMITE_POR_IP_MS,
} from '../../autenticacion.constants.js';
import type { RestablecimientoContrasenaService } from '../../aplicacion/restablecimiento-contrasena.service.js';
import { RestablecimientoContrasenaController } from '../restablecimiento-contrasena.controller.js';

function crear() {
  const servicio = {
    solicitar: vi.fn().mockResolvedValue(undefined),
    validar: vi.fn().mockResolvedValue(true),
    restablecer: vi.fn().mockResolvedValue(undefined),
  };
  const controlador = new RestablecimientoContrasenaController(
    servicio as unknown as RestablecimientoContrasenaService,
  );
  return { servicio, controlador };
}

const MENSAJE_SOLICITUD =
  'Si el correo está registrado, le enviamos un enlace para restablecer su contraseña.';

describe('RestablecimientoContrasenaController', () => {
  it('pedir el enlace pasa al servicio el correo y la IP, y responde siempre el mismo mensaje', async () => {
    const { servicio, controlador } = crear();

    const respuesta = await controlador.recuperar(
      { correoAcceso: 'ana@colegio.edu.pe' },
      '10.0.0.5',
    );

    expect(servicio.solicitar).toHaveBeenCalledExactlyOnceWith('ana@colegio.edu.pe', '10.0.0.5');
    expect(respuesta).toEqual({ mensaje: MENSAJE_SOLICITUD });
  });

  it('el mensaje de la solicitud no cambia aunque el servicio no encuentre la cuenta', async () => {
    const { servicio, controlador } = crear();
    servicio.solicitar.mockResolvedValue(undefined);

    const existente = await controlador.recuperar(
      { correoAcceso: 'ana@colegio.edu.pe' },
      '10.0.0.5',
    );
    const inexistente = await controlador.recuperar(
      { correoAcceso: 'nadie@colegio.edu.pe' },
      '10.0.0.5',
    );

    expect(inexistente).toEqual(existente);
  });

  it('validar el enlace devuelve si sirve, sin consumirlo', async () => {
    const { servicio, controlador } = crear();

    expect(await controlador.validar({ token: 'abc' })).toEqual({ valido: true });
    servicio.validar.mockResolvedValue(false);
    expect(await controlador.validar({ token: 'abc' })).toEqual({ valido: false });
    expect(servicio.validar).toHaveBeenCalledWith('abc');
  });

  it('restablecer pasa al servicio el token, la contraseña nueva y la IP', async () => {
    const { servicio, controlador } = crear();

    const respuesta = await controlador.restablecer(
      { token: 'abc', nuevaContrasena: 'ClaveNueva2026!' },
      '10.0.0.5',
    );

    expect(servicio.restablecer).toHaveBeenCalledExactlyOnceWith(
      'abc',
      'ClaveNueva2026!',
      '10.0.0.5',
    );
    expect(respuesta).toEqual({ mensaje: 'Contraseña cambiada correctamente' });
  });

  it('un enlace que no sirve llega al cliente como el error del servicio', async () => {
    const { servicio, controlador } = crear();
    servicio.restablecer.mockRejectedValue(
      new BadRequestException('El enlace no es válido o ya venció'),
    );

    await expect(
      controlador.restablecer({ token: 'abc', nuevaContrasena: 'ClaveNueva2026!' }, '10.0.0.5'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('límites por IP de los endpoints de restablecimiento', () => {
  const proto = RestablecimientoContrasenaController.prototype;

  /* oxlint-disable typescript/unbound-method -- los metadatos se leen del método; no se invoca. */
  it.each([
    ['recuperar', proto.recuperar, LIMITE_SOLICITUDES_POR_IP],
    ['validar', proto.validar, LIMITE_RESTABLECIMIENTOS_POR_IP],
    ['restablecer', proto.restablecer, LIMITE_RESTABLECIMIENTOS_POR_IP],
  ])('%s limita las peticiones por IP en la ventana de 15 minutos', (_nombre, metodo, limite) => {
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', metodo)).toBe(limite);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', metodo)).toBe(VENTANA_LIMITE_POR_IP_MS);
  });

  it.each([
    ['recuperar', proto.recuperar],
    ['validar', proto.validar],
    ['restablecer', proto.restablecer],
  ])('%s es público: solo lo protege el limitador, no la sesión', (_nombre, metodo) => {
    expect(Reflect.getMetadata(GUARDS_METADATA, metodo)).toEqual([ThrottlerGuard]);
  });
  /* oxlint-enable typescript/unbound-method */

  it('la ventana es de 15 minutos, 5 solicitudes para pedir el enlace y 10 para el resto', () => {
    expect(VENTANA_LIMITE_POR_IP_MS).toBe(15 * 60 * 1000);
    expect(LIMITE_SOLICITUDES_POR_IP).toBe(5);
    expect(LIMITE_RESTABLECIMIENTOS_POR_IP).toBe(10);
  });
});
