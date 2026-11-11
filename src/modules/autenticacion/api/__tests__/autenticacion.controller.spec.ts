import { describe, expect, it, vi } from 'vitest';
import type { AutenticacionService } from '../../aplicacion/autenticacion.service.js';
import { AutenticacionController } from '../autenticacion.controller.js';

function crear() {
  const servicio = {
    login: vi.fn().mockResolvedValue({ access_token: 'token' }),
    cerrarSesion: vi.fn().mockReturnValue({ message: 'Sesión cerrada correctamente' }),
    extenderSesion: vi.fn().mockReturnValue({ access_token: 'token-nuevo' }),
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
});
