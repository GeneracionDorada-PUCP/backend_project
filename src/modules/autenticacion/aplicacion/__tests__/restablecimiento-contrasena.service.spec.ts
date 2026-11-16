/**
 * @description Pruebas del restablecimiento de contraseña (TR-H15): pedir el enlace sin revelar si la cuenta
 * existe, validarlo y consumirlo una sola vez. El token en claro solo existe en el enlace del correo: nunca
 * debe aparecer en la bitácora ni en los registros del servidor.
 */
import { BadRequestException, Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { ResultadoAuditoria } from '../../../auditoria/dominio/registro-auditoria.types.js';
import {
  LIMITE_ENLACES_POR_CUENTA,
  MINUTOS_VIGENCIA_ENLACE,
  VENTANA_LIMITE_POR_CUENTA_MINUTOS,
} from '../../autenticacion.constants.js';
import type {
  CuentaParaRecuperacion,
  RepositorioCuentas,
} from '../../dominio/puertos/repositorio-cuentas.js';
import type { RepositorioTokensRestablecimiento } from '../../dominio/puertos/repositorio-tokens-restablecimiento.js';
import { hashearToken } from '../../dominio/token-restablecimiento.js';
import { RestablecimientoContrasenaService } from '../restablecimiento-contrasena.service.js';

const CUENTA: CuentaParaRecuperacion = {
  id: 'cta-1',
  correoAcceso: 'ana@colegio.edu.pe',
  estado: estado_cuenta.ACTIVA,
  personaId: 'per-1',
};
const IP = '::ffff:192.168.1.20';
const NUEVA = 'ClaveNueva2026!';

function crearEntorno(
  opciones: { cuenta?: CuentaParaRecuperacion | null; frontendUrl?: string | undefined } = {},
) {
  const cuenta = 'cuenta' in opciones ? opciones.cuenta : CUENTA;
  const cuentas = {
    buscarPorCorreo: vi.fn().mockResolvedValue(cuenta),
    buscarPersona: vi
      .fn()
      .mockResolvedValue({ id: 'per-1', nombres: 'Ana', apellidoPaterno: 'Flores' }),
  };
  const tokens = {
    crear: vi.fn().mockResolvedValue(undefined),
    contarCreadosDesde: vi.fn().mockResolvedValue(0),
    estaVigente: vi.fn().mockResolvedValue(true),
    restablecer: vi.fn().mockResolvedValue('cta-1'),
  };
  const mail = { enviarRestablecimiento: vi.fn().mockResolvedValue({ exito: true }) };
  const registrar = vi.fn().mockResolvedValue(undefined);
  const config = {
    get: (clave: string): string | undefined =>
      clave === 'FRONTEND_URL' && 'frontendUrl' in opciones
        ? opciones.frontendUrl
        : clave === 'FRONTEND_URL'
          ? 'https://colegio.edu.pe'
          : undefined,
  } as unknown as ConfigService;
  const servicio = new RestablecimientoContrasenaService(
    cuentas as unknown as RepositorioCuentas,
    tokens as unknown as RepositorioTokensRestablecimiento,
    mail as unknown as MailService,
    { registrar } as unknown as AuditoriaService,
    config,
  );
  return { servicio, cuentas, tokens, mail, registrar };
}

/** El token que viajó en el enlace del correo enviado. */
function tokenEnviado(mail: { enviarRestablecimiento: ReturnType<typeof vi.fn> }): string {
  const { enlace } = mail.enviarRestablecimiento.mock.calls[0][0] as { enlace: string };
  return new URL(enlace).searchParams.get('token') ?? '';
}

const eventos = (registrar: ReturnType<typeof vi.fn>): Record<string, unknown>[] =>
  registrar.mock.calls.map(([datos]) => datos as Record<string, unknown>);

/** Deja correr el trabajo de segundo plano de la solicitud (las promesas simuladas ya están resueltas). */
const vaciarSegundoPlano = (): Promise<void> => new Promise((resolver) => setImmediate(resolver));

/** Pide el enlace y espera a que termine también el trabajo de segundo plano. */
async function solicitar(
  servicio: RestablecimientoContrasenaService,
  correo: string,
  ip?: string,
): Promise<void> {
  await servicio.solicitar(correo, ip);
  await vaciarSegundoPlano();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RestablecimientoContrasenaService.solicitar', () => {
  it('con una cuenta activa guarda solo el hash, vence a los minutos de vigencia, envía el enlace y registra el éxito', async () => {
    const { servicio, tokens, mail, registrar } = crearEntorno();
    const antes = Date.now();

    await solicitar(servicio, 'ana@colegio.edu.pe', IP);

    const [cuentaId, hash, expiraEn, ahora] = tokens.crear.mock.calls[0] as [
      string,
      string,
      Date,
      Date,
    ];
    const token = tokenEnviado(mail);
    expect(cuentaId).toBe('cta-1');
    expect(hash).toBe(hashearToken(token));
    expect(hash).not.toContain(token);
    expect(expiraEn.getTime() - ahora.getTime()).toBe(MINUTOS_VIGENCIA_ENLACE * 60_000);
    expect(Math.abs(ahora.getTime() - antes)).toBeLessThan(5_000);
    expect(mail.enviarRestablecimiento).toHaveBeenCalledExactlyOnceWith({
      destinatario: 'ana@colegio.edu.pe',
      nombrePersona: 'Ana Flores',
      enlace: `https://colegio.edu.pe/restablecer-contrasena?token=${token}`,
      vigenciaMinutos: MINUTOS_VIGENCIA_ENLACE,
    });
    expect(eventos(registrar)).toEqual([
      {
        cuentaUsuarioId: 'cta-1',
        ip: '192.168.1.20',
        accion: 'SOLICITAR_RESTABLECIMIENTO',
        entidadAfectada: 'cuenta_usuario',
        entidadId: 'cta-1',
        resultado: ResultadoAuditoria.EXITO,
      },
    ]);
  });

  it('una cuenta pendiente también recibe el enlace', async () => {
    const { servicio, tokens, mail } = crearEntorno({
      cuenta: { ...CUENTA, estado: estado_cuenta.PENDIENTE },
    });

    await solicitar(servicio, 'ana@colegio.edu.pe', IP);

    expect(tokens.crear).toHaveBeenCalledTimes(1);
    expect(mail.enviarRestablecimiento).toHaveBeenCalledTimes(1);
  });

  it('busca la cuenta con el correo sin espacios al inicio ni al final', async () => {
    const { servicio, cuentas } = crearEntorno();

    await solicitar(servicio, '  ana@colegio.edu.pe  ', IP);

    expect(cuentas.buscarPorCorreo).toHaveBeenCalledExactlyOnceWith('ana@colegio.edu.pe');
  });

  it('un correo sin cuenta no guarda ni envía nada y queda registrado como rechazado', async () => {
    const { servicio, tokens, mail, registrar } = crearEntorno({ cuenta: null });

    await expect(servicio.solicitar('nadie@colegio.edu.pe', IP)).resolves.toBeUndefined();
    await vaciarSegundoPlano();

    expect(tokens.crear).not.toHaveBeenCalled();
    expect(mail.enviarRestablecimiento).not.toHaveBeenCalled();
    expect(eventos(registrar)).toEqual([
      {
        cuentaUsuarioId: null,
        ip: '192.168.1.20',
        accion: 'SOLICITAR_RESTABLECIMIENTO',
        entidadAfectada: null,
        entidadId: null,
        datosDespues: { correo: 'nadie@colegio.edu.pe', motivo: 'CUENTA_INEXISTENTE' },
        resultado: ResultadoAuditoria.RECHAZADO,
      },
    ]);
  });

  it.each([estado_cuenta.INACTIVA, estado_cuenta.BLOQUEADA])(
    'una cuenta %s no recibe nada y queda registrada como deshabilitada',
    async (estado) => {
      const { servicio, tokens, mail, registrar } = crearEntorno({
        cuenta: { ...CUENTA, estado },
      });

      await solicitar(servicio, 'ana@colegio.edu.pe', IP);

      expect(tokens.crear).not.toHaveBeenCalled();
      expect(mail.enviarRestablecimiento).not.toHaveBeenCalled();
      expect(eventos(registrar)[0]).toMatchObject({
        cuentaUsuarioId: 'cta-1',
        datosDespues: { motivo: 'CUENTA_DESHABILITADA' },
        resultado: ResultadoAuditoria.RECHAZADO,
      });
    },
  );

  it('con el tope de enlaces por cuenta alcanzado responde igual, pero no guarda ni envía', async () => {
    const { servicio, tokens, mail, registrar } = crearEntorno();
    tokens.contarCreadosDesde.mockResolvedValue(LIMITE_ENLACES_POR_CUENTA);
    const antes = Date.now();

    await expect(servicio.solicitar('ana@colegio.edu.pe', IP)).resolves.toBeUndefined();
    await vaciarSegundoPlano();

    const [cuentaId, desde] = tokens.contarCreadosDesde.mock.calls[0] as [string, Date];
    expect(cuentaId).toBe('cta-1');
    expect(antes - desde.getTime()).toBeGreaterThanOrEqual(
      VENTANA_LIMITE_POR_CUENTA_MINUTOS * 60_000 - 5_000,
    );
    expect(antes - desde.getTime()).toBeLessThanOrEqual(
      VENTANA_LIMITE_POR_CUENTA_MINUTOS * 60_000 + 5_000,
    );
    expect(tokens.crear).not.toHaveBeenCalled();
    expect(mail.enviarRestablecimiento).not.toHaveBeenCalled();
    expect(eventos(registrar)[0]).toMatchObject({
      datosDespues: { motivo: 'LIMITE_POR_CUENTA' },
      resultado: ResultadoAuditoria.RECHAZADO,
    });
  });

  it('con menos enlaces que el tope sigue enviando', async () => {
    const { servicio, tokens, mail } = crearEntorno();
    tokens.contarCreadosDesde.mockResolvedValue(LIMITE_ENLACES_POR_CUENTA - 1);

    await solicitar(servicio, 'ana@colegio.edu.pe', IP);

    expect(mail.enviarRestablecimiento).toHaveBeenCalledTimes(1);
  });

  it('la respuesta no espera a la base ni al correo: tarda lo mismo exista o no la cuenta', async () => {
    const { servicio, tokens, cuentas } = crearEntorno();
    tokens.contarCreadosDesde.mockReturnValue(new Promise<never>(() => undefined));
    tokens.crear.mockReturnValue(new Promise<never>(() => undefined));

    await expect(servicio.solicitar('ana@colegio.edu.pe', IP)).resolves.toBeUndefined();

    // Solo la búsqueda de la cuenta se espera: es la misma consulta para cualquier correo.
    expect(cuentas.buscarPorCorreo).toHaveBeenCalledTimes(1);
  });

  it('el nombre del saludo se busca por la persona de la cuenta, en segundo plano', async () => {
    const { servicio, cuentas, mail } = crearEntorno();
    cuentas.buscarPersona.mockReturnValue(new Promise<never>(() => undefined));

    await expect(servicio.solicitar('ana@colegio.edu.pe', IP)).resolves.toBeUndefined();
    await vaciarSegundoPlano();

    expect(cuentas.buscarPersona).toHaveBeenCalledExactlyOnceWith('per-1');
    expect(mail.enviarRestablecimiento).not.toHaveBeenCalled();
  });

  it('si no encuentra a la persona, el correo saluda con el correo de acceso', async () => {
    const { servicio, cuentas, mail } = crearEntorno();
    cuentas.buscarPersona.mockResolvedValue(null);

    await solicitar(servicio, 'ana@colegio.edu.pe', IP);

    expect(mail.enviarRestablecimiento).toHaveBeenCalledWith(
      expect.objectContaining({ nombrePersona: 'ana@colegio.edu.pe' }),
    );
  });

  it('un fallo al buscar a la persona no deja guardado un enlace que nunca se enviará', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { servicio, cuentas, tokens, mail } = crearEntorno();
    cuentas.buscarPersona.mockRejectedValue(new Error('base de datos caída'));

    await solicitar(servicio, 'ana@colegio.edu.pe', IP);

    expect(aviso).toHaveBeenCalled();
    expect(tokens.crear).not.toHaveBeenCalled();
    expect(mail.enviarRestablecimiento).not.toHaveBeenCalled();
  });

  it('un fallo al guardar el enlace no hace fallar la solicitud y queda como aviso', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { servicio, tokens, mail } = crearEntorno();
    tokens.crear.mockRejectedValue(new Error('base de datos caída'));

    await expect(servicio.solicitar('ana@colegio.edu.pe', IP)).resolves.toBeUndefined();
    await vaciarSegundoPlano();

    expect(aviso).toHaveBeenCalled();
    expect(mail.enviarRestablecimiento).not.toHaveBeenCalled();
  });

  it('termina aunque el envío del correo siga pendiente: no espera al servidor de correo', async () => {
    const { servicio, mail } = crearEntorno();
    mail.enviarRestablecimiento.mockReturnValue(new Promise<never>(() => undefined));

    await expect(servicio.solicitar('ana@colegio.edu.pe', IP)).resolves.toBeUndefined();
  });

  it('un fallo del envío no hace fallar la solicitud y queda como aviso, sin el token', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { servicio, mail } = crearEntorno();
    mail.enviarRestablecimiento.mockResolvedValue({ exito: false, error: 'conexión rechazada' });

    await expect(servicio.solicitar('ana@colegio.edu.pe', IP)).resolves.toBeUndefined();
    await new Promise((resolver) => setImmediate(resolver));

    expect(aviso).toHaveBeenCalled();
    expect(JSON.stringify(aviso.mock.calls)).not.toContain(tokenEnviado(mail));
  });

  it('un envío que lanza un error tampoco hace fallar la solicitud', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { servicio, mail } = crearEntorno();
    mail.enviarRestablecimiento.mockRejectedValue(new Error('caída del servidor'));

    await expect(servicio.solicitar('ana@colegio.edu.pe', IP)).resolves.toBeUndefined();
    await new Promise((resolver) => setImmediate(resolver));
  });

  it('el token nunca aparece en la bitácora', async () => {
    const { servicio, mail, registrar } = crearEntorno();

    await solicitar(servicio, 'ana@colegio.edu.pe', IP);

    expect(JSON.stringify(registrar.mock.calls)).not.toContain(tokenEnviado(mail));
  });

  it('sin FRONTEND_URL usa la dirección local de desarrollo, y quita la barra final si la hay', async () => {
    const sinUrl = crearEntorno({ frontendUrl: undefined });
    await solicitar(sinUrl.servicio, 'ana@colegio.edu.pe', IP);
    expect(
      (sinUrl.mail.enviarRestablecimiento.mock.calls[0][0] as { enlace: string }).enlace,
    ).toMatch(/^http:\/\/localhost:5173\/restablecer-contrasena\?token=/);

    const conBarra = crearEntorno({ frontendUrl: 'https://colegio.edu.pe/' });
    await solicitar(conBarra.servicio, 'ana@colegio.edu.pe', IP);
    expect(
      (conBarra.mail.enviarRestablecimiento.mock.calls[0][0] as { enlace: string }).enlace,
    ).toMatch(/^https:\/\/colegio\.edu\.pe\/restablecer-contrasena\?token=/);
  });
});

describe('RestablecimientoContrasenaService.validar', () => {
  it('pregunta por el hash del token, no por el token, y devuelve lo que responde el repositorio', async () => {
    const { servicio, tokens } = crearEntorno();

    expect(await servicio.validar('token-en-claro')).toBe(true);
    tokens.estaVigente.mockResolvedValue(false);
    expect(await servicio.validar('token-en-claro')).toBe(false);

    const [hash, ahora] = tokens.estaVigente.mock.calls[0] as [string, Date];
    expect(hash).toBe(hashearToken('token-en-claro'));
    expect(ahora).toBeInstanceOf(Date);
  });
});

describe('RestablecimientoContrasenaService.restablecer', () => {
  it('con un enlace vigente guarda el hash bcrypt de la contraseña tal como se escribió y registra el éxito', async () => {
    const { servicio, tokens, registrar } = crearEntorno();

    await servicio.restablecer('token-en-claro', `${NUEVA} `, IP);

    const [hashToken, hashClave, ahora] = tokens.restablecer.mock.calls[0] as [
      string,
      string,
      Date,
    ];
    expect(hashToken).toBe(hashearToken('token-en-claro'));
    expect(ahora).toBeInstanceOf(Date);
    expect(await bcrypt.compare(`${NUEVA} `, hashClave)).toBe(true);
    expect(await bcrypt.compare(NUEVA, hashClave)).toBe(false);
    expect(eventos(registrar)).toEqual([
      {
        cuentaUsuarioId: 'cta-1',
        ip: '192.168.1.20',
        accion: 'RESTABLECER_CONTRASENA',
        entidadAfectada: 'cuenta_usuario',
        entidadId: 'cta-1',
        resultado: ResultadoAuditoria.EXITO,
      },
    ]);
  });

  it('con un enlace que no sirve lanza el error genérico y registra el rechazo sin contraseñas ni token', async () => {
    const { servicio, tokens, registrar } = crearEntorno();
    tokens.restablecer.mockResolvedValue(null);

    await expect(servicio.restablecer('token-en-claro', NUEVA, IP)).rejects.toThrow(
      new BadRequestException('El enlace no es válido o ya venció'),
    );

    expect(eventos(registrar)).toEqual([
      {
        cuentaUsuarioId: null,
        ip: '192.168.1.20',
        accion: 'RESTABLECER_CONTRASENA',
        entidadAfectada: null,
        entidadId: null,
        datosDespues: { motivo: 'ENLACE_INVALIDO' },
        resultado: ResultadoAuditoria.RECHAZADO,
      },
    ]);
    const texto = JSON.stringify(registrar.mock.calls);
    expect(texto).not.toContain(NUEVA);
    expect(texto).not.toContain('token-en-claro');
  });

  it('la IP sin conocer se registra como null', async () => {
    const { servicio, registrar } = crearEntorno();

    await servicio.restablecer('token-en-claro', NUEVA);

    expect(eventos(registrar)[0]?.ip).toBeNull();
  });
});
