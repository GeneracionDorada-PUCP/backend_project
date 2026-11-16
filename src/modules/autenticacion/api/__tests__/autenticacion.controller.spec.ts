import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { AUDITAR_KEY } from '../../../auditoria/auditoria.constants.js';
import type { AutenticacionService } from '../../aplicacion/autenticacion.service.js';
import { AutenticacionController } from '../autenticacion.controller.js';

function crear() {
  const servicio = {
    login: vi.fn().mockResolvedValue({ access_token: 'token' }),
    cerrarSesion: vi.fn().mockReturnValue({ message: 'Sesión cerrada correctamente' }),
    extenderSesion: vi.fn().mockReturnValue({ access_token: 'token-nuevo' }),
    cambiarContrasena: vi.fn().mockResolvedValue({ mensaje: 'ok', access_token: 'token-nuevo' }),
    cambiarPasswordInicial: vi
      .fn()
      .mockResolvedValue({ mensaje: 'ok', access_token: 'token-nuevo' }),
  };
  const controlador = new AutenticacionController(servicio as unknown as AutenticacionService);
  return { servicio, controlador };
}

describe('AutenticacionController', () => {
  it('el inicio de sesión pasa al servicio la IP de la solicitud', async () => {
    const { servicio, controlador } = crear();

    await controlador.login(
      { correoAcceso: 'a@colegio.edu.pe', contrasena: 'Clave123!' },
      '::ffff:10.0.0.5',
    );

    expect(servicio.login).toHaveBeenCalledExactlyOnceWith(
      'a@colegio.edu.pe',
      'Clave123!',
      '::ffff:10.0.0.5',
    );
  });

  it('el cierre de sesión pasa al servicio la cuenta autenticada y la IP', () => {
    const { servicio, controlador } = crear();

    const sesion = { jti: 'jti-1', emitidoEn: 1_000, expiraEn: 2_800, extensiones: 0 };
    const respuesta = controlador.logout(
      { id: 'cta-1', correo: 'a@colegio.edu.pe', roles: [], sesion } as never,
      '10.0.0.5',
    );

    expect(servicio.cerrarSesion).toHaveBeenCalledExactlyOnceWith('cta-1', '10.0.0.5', sesion);
    expect(respuesta).toEqual({ message: 'Sesión cerrada correctamente' });
  });

  it('extender la sesión pasa al servicio el usuario autenticado y la IP, y devuelve el token nuevo', () => {
    const { servicio, controlador } = crear();
    const usuario = { id: 'cta-1', correo: 'a@colegio.edu.pe', roles: [] } as never;

    const respuesta = controlador.extenderSesion(usuario, '10.0.0.5');

    expect(servicio.extenderSesion).toHaveBeenCalledExactlyOnceWith(usuario, '10.0.0.5');
    expect(respuesta).toEqual({ access_token: 'token-nuevo' });
  });

  it('«me» devuelve el usuario que ya validó la estrategia, sin los datos internos de la sesión', () => {
    const { controlador } = crear();
    const usuario = {
      id: 'cta-1',
      correo: 'a@colegio.edu.pe',
      roles: ['Tutor'],
      nombres: 'Ana',
      apellidoPaterno: 'Pérez',
      apellidoMaterno: null,
      debeCambiarPassword: false,
      sesion: { jti: 'jti-1', emitidoEn: 1_000, expiraEn: 2_800, extensiones: 0 },
    };

    const respuesta = controlador.me(usuario);

    expect(respuesta).toEqual({
      id: 'cta-1',
      correo: 'a@colegio.edu.pe',
      roles: ['Tutor'],
      nombres: 'Ana',
      apellidoPaterno: 'Pérez',
      apellidoMaterno: null,
      debeCambiarPassword: false,
    });
    expect(respuesta).not.toHaveProperty('sesion');
  });

  it('cambiar la contraseña pasa al servicio la cuenta, el cuerpo y la IP, y devuelve el token nuevo', async () => {
    const { servicio, controlador } = crear();
    const usuario = { id: 'cta-1', correo: 'a@colegio.edu.pe', roles: [] } as never;
    const cuerpo = { contrasenaActual: 'ClaveActual2026!', nuevaContrasena: 'ClaveNueva2026!' };

    const respuesta = await controlador.cambiarContrasena(usuario, cuerpo, '10.0.0.5');

    expect(servicio.cambiarContrasena).toHaveBeenCalledExactlyOnceWith('cta-1', cuerpo, '10.0.0.5');
    expect(respuesta).toEqual({ mensaje: 'ok', access_token: 'token-nuevo' });
  });

  it('cambiar la contraseña queda en la bitácora con la acción CAMBIAR_CONTRASENA sobre la cuenta', () => {
    const metadatos = new Reflector().get<{ accion: string; entidad: string }>(
      AUDITAR_KEY,
      // oxlint-disable-next-line typescript/unbound-method -- Reflector lee los metadatos del método; no lo invoca.
      AutenticacionController.prototype.cambiarContrasena,
    );

    expect(metadatos).toMatchObject({ accion: 'CAMBIAR_CONTRASENA', entidad: 'cuenta_usuario' });
  });

  it('la contraseña inicial devuelve el token nuevo que entrega el servicio', async () => {
    const { servicio, controlador } = crear();
    const usuario = { id: 'cta-1', correo: 'a@colegio.edu.pe', roles: [] } as never;

    const respuesta = await controlador.cambiarPasswordInicial(usuario, {
      nuevaContrasena: 'ClaveNueva2026!',
    });

    expect(servicio.cambiarPasswordInicial).toHaveBeenCalledExactlyOnceWith(
      'cta-1',
      'ClaveNueva2026!',
    );
    expect(respuesta).toEqual({ mensaje: 'ok', access_token: 'token-nuevo' });
  });
});
