/**
 * @fileoverview Pruebas unitarias para el flujo de primer acceso y cambio de contraseña.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Valida el acceso con credenciales temporales y activación a ACTIVA.
 */
import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { RepositorioCuentas } from '../../dominio/puertos/repositorio-cuentas.js';
import { AutenticacionService } from '../autenticacion.service.js';
import { RevocacionTokens } from '../revocacion-tokens.js';

function crearServicioConMocks() {
  const hashValido = bcrypt.hashSync('TempPassword123!', 10);

  const cuentaMock = {
    id: 'cta-1',
    persona_id: 'per-1',
    correo_acceso: 'usuario@colegio.edu.pe',
    contrasena_hash: hashValido,
    // Se tipa con el enum completo: las pruebas cambian el estado a ACTIVA y BLOQUEADA.
    estado: estado_cuenta.PENDIENTE as estado_cuenta,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    persona: {
      id: 'per-1',
      nombres: 'Carlos',
      apellido_paterno: 'García',
      apellido_materno: 'López',
    },
    cuenta_rol: [
      {
        rol: { id: 'rol-1', nombre: Rol.DOCENTE },
      },
    ],
  };

  const prisma = {
    cuenta_usuario: {
      findUnique: vi.fn().mockResolvedValue(cuentaMock),
      update: vi.fn().mockImplementation((args) => ({
        ...cuentaMock,
        ...args.data,
      })),
    },
  };

  const jwtService = {
    sign: vi.fn().mockReturnValue('mock-jwt-token'),
  };

  const guardarContrasena = vi.fn().mockResolvedValue(undefined);
  const cuentas = {
    buscarPorId: vi.fn().mockImplementation(() => Promise.resolve(cuentaMock)),
    guardarContrasena,
  };

  const servicio = new AutenticacionService(
    prisma as unknown as PrismaService,
    jwtService as unknown as JwtService,
    {} as unknown as MailService,
    { registrar: vi.fn() } as unknown as AuditoriaService,
    new RevocacionTokens(),
    cuentas as unknown as RepositorioCuentas,
  );

  return { servicio, prisma, cuentaMock, hashValido, guardarContrasena };
}

describe('AutenticacionService: Primer Acceso y Cambio de Contraseña', () => {
  it('permite login con cuenta en estado PENDIENTE e indica debeCambiarPassword: true', async () => {
    const { servicio, cuentaMock } = crearServicioConMocks();
    cuentaMock.estado = estado_cuenta.PENDIENTE;

    const respuesta = await servicio.login('usuario@colegio.edu.pe', 'TempPassword123!');

    expect(respuesta.access_token).toBe('mock-jwt-token');
    expect(respuesta.debeCambiarPassword).toBe(true);
    expect(respuesta.usuario.debeCambiarPassword).toBe(true);
    expect(respuesta.usuario.nombres).toBe('Carlos');
  });

  it('permite login con cuenta ACTIVA e indica debeCambiarPassword: false', async () => {
    const { servicio, cuentaMock } = crearServicioConMocks();
    cuentaMock.estado = estado_cuenta.ACTIVA;

    const respuesta = await servicio.login('usuario@colegio.edu.pe', 'TempPassword123!');

    expect(respuesta.debeCambiarPassword).toBe(false);
    expect(respuesta.usuario.debeCambiarPassword).toBe(false);
  });

  it('cambiarPasswordInicial actualiza la contraseña y activa la cuenta a ACTIVA', async () => {
    const { servicio, cuentaMock, guardarContrasena } = crearServicioConMocks();
    cuentaMock.estado = estado_cuenta.PENDIENTE;

    const res = await servicio.cambiarPasswordInicial('cta-1', 'MiNuevaClaveSegura2026!');

    expect(res.mensaje).toContain('Cuenta activada');
    const [cuentaId, hash, ahora] = guardarContrasena.mock.calls[0] as [string, string, Date];
    expect(cuentaId).toBe('cta-1');
    expect(ahora).toBeInstanceOf(Date);
    expect(await bcrypt.compare('MiNuevaClaveSegura2026!', hash)).toBe(true);
  });

  it('cambiarPasswordInicial entrega un token nuevo para que la sesión no se cierre con el cambio', async () => {
    const { servicio, cuentaMock } = crearServicioConMocks();
    cuentaMock.estado = estado_cuenta.PENDIENTE;

    const res = await servicio.cambiarPasswordInicial('cta-1', 'MiNuevaClaveSegura2026!');

    expect(res.access_token).toBe('mock-jwt-token');
  });

  it('cambiarPasswordInicial rechaza una cuenta ACTIVA: ya tiene contraseña y debe usar el cambio con la actual', async () => {
    const { servicio, cuentaMock, guardarContrasena } = crearServicioConMocks();
    cuentaMock.estado = estado_cuenta.ACTIVA;

    await expect(
      servicio.cambiarPasswordInicial('cta-1', 'MiNuevaClaveSegura2026!'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(guardarContrasena).not.toHaveBeenCalled();
  });

  it('lanza BadRequestException si la nueva contraseña es idéntica a la anterior', async () => {
    const { servicio, cuentaMock } = crearServicioConMocks();
    cuentaMock.estado = estado_cuenta.PENDIENTE;

    await expect(servicio.cambiarPasswordInicial('cta-1', 'TempPassword123!')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('lanza UnauthorizedException si la cuenta está BLOQUEADA', async () => {
    const { servicio, cuentaMock } = crearServicioConMocks();
    cuentaMock.estado = estado_cuenta.BLOQUEADA;

    await expect(servicio.cambiarPasswordInicial('cta-1', 'NuevaClaveSegura2026!')).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
