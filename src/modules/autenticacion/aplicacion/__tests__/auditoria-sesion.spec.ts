/**
 * @description Pruebas de la auditoría del inicio y cierre de sesión (RC-05): se registran los éxitos, los
 * rechazos con su motivo y el bloqueo de la cuenta, sin guardar nunca contraseñas.
 */
import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { ResultadoAuditoria } from '../../../auditoria/dominio/registro-auditoria.types.js';
import { MAX_INTENTOS_FALLIDOS } from '../../autenticacion.constants.js';
import { AutenticacionService } from '../autenticacion.service.js';
import type { RepositorioCuentas } from '../../dominio/puertos/repositorio-cuentas.js';
import { RevocacionTokens } from '../revocacion-tokens.js';

const CLAVE = 'ClaveCorrecta2026!';
const CORREO = 'usuario@colegio.edu.pe';
const IP = '::ffff:192.168.1.20';

function crearEntorno(cuenta: Record<string, unknown> | null) {
  const cuentaMock =
    cuenta === null
      ? null
      : {
          id: 'cta-1',
          persona_id: 'per-1',
          correo_acceso: CORREO,
          contrasena_hash: bcrypt.hashSync(CLAVE, 4),
          estado: estado_cuenta.ACTIVA as estado_cuenta,
          intentos_fallidos: 0,
          bloqueado_hasta: null as Date | null,
          persona: { nombres: 'Carlos', apellido_paterno: 'García', apellido_materno: null },
          cuenta_rol: [{ rol: { id: 'rol-1', nombre: Rol.DOCENTE } }],
          ...cuenta,
        };
  const prisma = {
    cuenta_usuario: {
      findUnique: vi.fn().mockResolvedValue(cuentaMock),
      update: vi
        .fn()
        .mockImplementation((args: { data: object }) => ({ ...cuentaMock, ...args.data })),
    },
  };
  const registrar = vi.fn().mockResolvedValue(undefined);
  const servicio = new AutenticacionService(
    prisma as unknown as PrismaService,
    { sign: vi.fn().mockReturnValue('token') } as unknown as JwtService,
    {} as unknown as MailService,
    { registrar } as unknown as AuditoriaService,
    new RevocacionTokens(),
    {
      guardarIntentosFallidos: vi.fn().mockResolvedValue(undefined),
    } as unknown as RepositorioCuentas,
  );
  return { servicio, registrar };
}

/** Eventos registrados, sin importar el orden de las llamadas. */
function eventos(registrar: ReturnType<typeof vi.fn>) {
  return registrar.mock.calls.map(([datos]) => datos as Record<string, unknown>);
}

describe('auditoría del inicio de sesión', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('un inicio correcto registra el éxito con la cuenta y la IP sin el prefijo IPv6', async () => {
    const { servicio, registrar } = crearEntorno({});

    await servicio.login(CORREO, CLAVE, IP);

    expect(eventos(registrar)).toEqual([
      {
        cuentaUsuarioId: 'cta-1',
        ip: '192.168.1.20',
        accion: 'INICIAR_SESION',
        entidadAfectada: 'cuenta_usuario',
        entidadId: 'cta-1',
        resultado: ResultadoAuditoria.EXITO,
      },
    ]);
  });

  it('un correo inexistente se registra como rechazado con el correo escrito y sin cuenta', async () => {
    const { servicio, registrar } = crearEntorno(null);

    await expect(servicio.login('nadie@colegio.edu.pe', CLAVE, IP)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(eventos(registrar)).toEqual([
      {
        cuentaUsuarioId: null,
        ip: '192.168.1.20',
        accion: 'INICIAR_SESION',
        entidadAfectada: null,
        entidadId: null,
        datosDespues: { correo: 'nadie@colegio.edu.pe', motivo: 'CUENTA_INEXISTENTE' },
        resultado: ResultadoAuditoria.RECHAZADO,
      },
    ]);
  });

  it('una clave incorrecta se registra como rechazada con la cuenta, y nunca guarda la clave', async () => {
    const { servicio, registrar } = crearEntorno({});

    await expect(servicio.login(CORREO, 'ClaveEquivocada1!', IP)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(eventos(registrar)).toEqual([
      expect.objectContaining({
        cuentaUsuarioId: 'cta-1',
        entidadId: 'cta-1',
        accion: 'INICIAR_SESION',
        datosDespues: { correo: CORREO, motivo: 'CREDENCIALES_INVALIDAS' },
        resultado: ResultadoAuditoria.RECHAZADO,
      }),
    ]);
    expect(JSON.stringify(registrar.mock.calls)).not.toContain('ClaveEquivocada1!');
  });

  it('el intento que alcanza el máximo registra además el bloqueo de la cuenta', async () => {
    const { servicio, registrar } = crearEntorno({ intentos_fallidos: MAX_INTENTOS_FALLIDOS - 1 });

    await expect(servicio.login(CORREO, 'ClaveEquivocada1!', IP)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(eventos(registrar).map((e) => [e.accion, e.resultado])).toEqual([
      ['INICIAR_SESION', ResultadoAuditoria.RECHAZADO],
      ['BLOQUEAR_CUENTA', ResultadoAuditoria.EXITO],
    ]);
    expect(eventos(registrar)[1]).toMatchObject({
      cuentaUsuarioId: 'cta-1',
      entidadAfectada: 'cuenta_usuario',
      entidadId: 'cta-1',
    });
  });

  it('un intento mientras la cuenta está bloqueada se registra como rechazado por bloqueo', async () => {
    const { servicio, registrar } = crearEntorno({
      bloqueado_hasta: new Date(Date.now() + 10 * 60000),
    });

    await expect(servicio.login(CORREO, CLAVE, IP)).rejects.toBeInstanceOf(UnauthorizedException);

    expect(eventos(registrar)).toEqual([
      expect.objectContaining({
        cuentaUsuarioId: 'cta-1',
        datosDespues: { correo: CORREO, motivo: 'CUENTA_BLOQUEADA' },
        resultado: ResultadoAuditoria.RECHAZADO,
      }),
    ]);
  });

  it('un intento con la cuenta deshabilitada se registra como rechazado por estado', async () => {
    const { servicio, registrar } = crearEntorno({ estado: estado_cuenta.INACTIVA });

    await expect(servicio.login(CORREO, CLAVE, IP)).rejects.toBeInstanceOf(UnauthorizedException);

    expect(eventos(registrar)).toEqual([
      expect.objectContaining({
        cuentaUsuarioId: 'cta-1',
        datosDespues: { correo: CORREO, motivo: 'CUENTA_DESHABILITADA' },
        resultado: ResultadoAuditoria.RECHAZADO,
      }),
    ]);
  });

  it('sin IP conocida registra la IP en null', async () => {
    const { servicio, registrar } = crearEntorno({});

    await servicio.login(CORREO, CLAVE);

    expect(eventos(registrar)[0]?.ip).toBeNull();
  });

  it('la respuesta del inicio no espera a que termine el registro de auditoría', async () => {
    const { servicio, registrar } = crearEntorno({});
    registrar.mockReturnValue(new Promise<void>(() => undefined));

    await expect(servicio.login(CORREO, CLAVE, IP)).resolves.toMatchObject({
      access_token: 'token',
    });
  });
});

describe('auditoría del cierre de sesión', () => {
  it('registra el cierre con la cuenta que cierra y la IP', () => {
    const { servicio, registrar } = crearEntorno({});

    const respuesta = servicio.cerrarSesion('cta-1', IP);

    expect(respuesta).toEqual({ message: 'Sesión cerrada correctamente' });
    expect(eventos(registrar)).toEqual([
      {
        cuentaUsuarioId: 'cta-1',
        ip: '192.168.1.20',
        accion: 'CERRAR_SESION',
        entidadAfectada: 'cuenta_usuario',
        entidadId: 'cta-1',
        resultado: ResultadoAuditoria.EXITO,
      },
    ]);
  });
});
