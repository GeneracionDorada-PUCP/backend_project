/**
 * @description Pruebas del cambio de contraseña con la sesión iniciada (TR-H16): pide la contraseña actual,
 * aplica la política, cuenta los intentos fallidos como el inicio de sesión y entrega un token nuevo para
 * que la sesión en curso no se cierre con el cambio.
 */
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { MAX_INTENTOS_FALLIDOS } from '../../autenticacion.constants.js';
import type { RepositorioCuentas } from '../../dominio/puertos/repositorio-cuentas.js';
import { AutenticacionService } from '../autenticacion.service.js';
import { RevocacionTokens } from '../revocacion-tokens.js';

const ACTUAL = 'ClaveActual2026!';
const NUEVA = 'ClaveNueva2026!';
const INCORRECTA = 'Equivocada1!';

function crearEntorno(cuenta: Record<string, unknown> | null = {}) {
  const cuentaMock =
    cuenta === null
      ? null
      : {
          id: 'cta-1',
          persona_id: 'per-1',
          correo_acceso: 'usuario@colegio.edu.pe',
          contrasena_hash: bcrypt.hashSync(ACTUAL, 4),
          estado: estado_cuenta.ACTIVA as estado_cuenta,
          intentos_fallidos: 0,
          bloqueado_hasta: null as Date | null,
          persona: { nombres: 'Carlos', apellido_paterno: 'García', apellido_materno: null },
          cuenta_rol: [{ rol: { id: 'rol-1', nombre: Rol.DOCENTE } }],
          ...cuenta,
        };
  const guardarContrasena = vi.fn().mockResolvedValue(undefined);
  const guardarIntentosFallidos = vi.fn().mockResolvedValue(undefined);
  const cuentas = {
    buscarPorId: vi.fn().mockResolvedValue(cuentaMock),
    guardarContrasena,
    guardarIntentosFallidos,
  };
  const sign = vi.fn().mockReturnValue('token-nuevo');
  const registrar = vi.fn().mockResolvedValue(undefined);
  const servicio = new AutenticacionService(
    {} as unknown as PrismaService,
    { sign } as unknown as JwtService,
    {} as unknown as MailService,
    { registrar } as unknown as AuditoriaService,
    new RevocacionTokens(),
    cuentas as unknown as RepositorioCuentas,
  );
  return { servicio, guardarContrasena, guardarIntentosFallidos, sign, registrar };
}

describe('AutenticacionService.cambiarContrasena', () => {
  it('con la contraseña actual correcta guarda la nueva y entrega un token nuevo sin extensiones', async () => {
    const { servicio, guardarContrasena, sign } = crearEntorno();

    const respuesta = await servicio.cambiarContrasena('cta-1', {
      contrasenaActual: ACTUAL,
      nuevaContrasena: NUEVA,
    });

    expect(respuesta.access_token).toBe('token-nuevo');
    expect(respuesta.mensaje).toBeTruthy();
    expect(sign.mock.calls[0][0]).toMatchObject({ sub: 'cta-1', roles: [Rol.DOCENTE], ext: 0 });
    const [cuentaId, hash, ahora] = guardarContrasena.mock.calls[0] as [string, string, Date];
    expect(cuentaId).toBe('cta-1');
    expect(ahora).toBeInstanceOf(Date);
    expect(await bcrypt.compare(NUEVA, hash)).toBe(true);
  });

  it('guarda la contraseña tal como se escribió, sin recortar los espacios', async () => {
    const { servicio, guardarContrasena } = crearEntorno();

    await servicio.cambiarContrasena('cta-1', {
      contrasenaActual: ACTUAL,
      nuevaContrasena: `${NUEVA} `,
    });

    const hash = guardarContrasena.mock.calls[0][1] as string;
    expect(await bcrypt.compare(`${NUEVA} `, hash)).toBe(true);
    expect(await bcrypt.compare(NUEVA, hash)).toBe(false);
  });

  it('con la contraseña actual incorrecta suma un intento fallido y no cambia la contraseña', async () => {
    const { servicio, guardarContrasena, guardarIntentosFallidos } = crearEntorno();

    await expect(
      servicio.cambiarContrasena('cta-1', { contrasenaActual: INCORRECTA, nuevaContrasena: NUEVA }),
    ).rejects.toThrow(new BadRequestException('La contraseña actual es incorrecta'));

    expect(guardarIntentosFallidos).toHaveBeenCalledExactlyOnceWith('cta-1', 1, null);
    expect(guardarContrasena).not.toHaveBeenCalled();
  });

  it('el intento incorrecto que alcanza el máximo bloquea la cuenta y lo deja en la bitácora', async () => {
    const { servicio, guardarIntentosFallidos, registrar } = crearEntorno({
      intentos_fallidos: MAX_INTENTOS_FALLIDOS - 1,
    });

    await expect(
      servicio.cambiarContrasena('cta-1', { contrasenaActual: INCORRECTA, nuevaContrasena: NUEVA }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const bloqueo = guardarIntentosFallidos.mock.calls[0][2] as Date;
    expect(bloqueo.getTime()).toBeGreaterThan(Date.now());
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ accion: 'BLOQUEAR_CUENTA', cuentaUsuarioId: 'cta-1' }),
    );
    expect(JSON.stringify(registrar.mock.calls)).not.toContain(INCORRECTA);
  });

  it('rechaza una contraseña nueva igual a la actual sin escribir nada', async () => {
    const { servicio, guardarContrasena, guardarIntentosFallidos } = crearEntorno();

    await expect(
      servicio.cambiarContrasena('cta-1', { contrasenaActual: ACTUAL, nuevaContrasena: ACTUAL }),
    ).rejects.toThrow(
      new BadRequestException('La nueva contraseña debe ser distinta de la actual'),
    );

    expect(guardarContrasena).not.toHaveBeenCalled();
    expect(guardarIntentosFallidos).not.toHaveBeenCalled();
  });

  it('una cuenta pendiente debe establecer su contraseña inicial y no usa este cambio', async () => {
    const { servicio, guardarContrasena } = crearEntorno({ estado: estado_cuenta.PENDIENTE });

    await expect(
      servicio.cambiarContrasena('cta-1', { contrasenaActual: ACTUAL, nuevaContrasena: NUEVA }),
    ).rejects.toThrow(
      new BadRequestException('Debe establecer su contraseña inicial antes de cambiarla'),
    );

    expect(guardarContrasena).not.toHaveBeenCalled();
  });

  it('una cuenta inexistente responde que no se encontró', async () => {
    const { servicio } = crearEntorno(null);

    await expect(
      servicio.cambiarContrasena('cta-x', { contrasenaActual: ACTUAL, nuevaContrasena: NUEVA }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('una cuenta bloqueada o inactiva no puede cambiar la contraseña', async () => {
    const { servicio, guardarContrasena } = crearEntorno({ estado: estado_cuenta.INACTIVA });

    await expect(
      servicio.cambiarContrasena('cta-1', { contrasenaActual: ACTUAL, nuevaContrasena: NUEVA }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(guardarContrasena).not.toHaveBeenCalled();
  });
});
