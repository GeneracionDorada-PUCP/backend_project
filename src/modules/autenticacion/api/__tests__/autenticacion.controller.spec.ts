import { describe, expect, it, vi } from 'vitest';
import type { AutenticacionService } from '../../aplicacion/autenticacion.service.js';
import { AutenticacionController } from '../autenticacion.controller.js';

function crear() {
  const servicio = {
    login: vi.fn().mockResolvedValue({ access_token: 'token' }),
    cerrarSesion: vi.fn().mockReturnValue({ message: 'Sesión cerrada correctamente' }),
  };
  const controlador = new AutenticacionController(servicio as unknown as AutenticacionService);
  return { servicio, controlador };
}

describe('AutenticacionController', () => {
  it('el inicio de sesión pasa al servicio la IP de la solicitud', async () => {
    const { servicio, controlador } = crear();

    await controlador.login({ correoAcceso: 'a@colegio.edu.pe', contrasena: 'Clave123!' }, '::ffff:10.0.0.5');

    expect(servicio.login).toHaveBeenCalledExactlyOnceWith(
      'a@colegio.edu.pe',
      'Clave123!',
      '::ffff:10.0.0.5',
    );
  });

  it('el cierre de sesión pasa al servicio la cuenta autenticada y la IP', () => {
    const { servicio, controlador } = crear();

    const respuesta = controlador.logout(
      { id: 'cta-1', correo: 'a@colegio.edu.pe', roles: [] } as never,
      '10.0.0.5',
    );

    expect(servicio.cerrarSesion).toHaveBeenCalledExactlyOnceWith('cta-1', '10.0.0.5');
    expect(respuesta).toEqual({ message: 'Sesión cerrada correctamente' });
  });
});
