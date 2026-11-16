/**
 * @description Pruebas del correo de restablecimiento de contraseña (TR-H15): plantilla, modo simulado y envío.
 * El enlace lleva el token en claro, así que nunca debe quedar en los registros del servidor.
 */
import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../logger/logger.service.js';
import { MailService } from '../mail.service.js';
import type { DatosCorreoRestablecimiento } from '../mail.types.js';

/** Doble del nombre de la institución: estas pruebas no dependen de la base de datos. */
const NOMBRE_DE_PRUEBA = { obtener: () => Promise.resolve('Colegio San Martín') } as never;

const sendMail = vi.fn();
vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail })) },
}));

const ENLACE = 'https://colegio.edu.pe/restablecer-contrasena?token=abc123TOKEN_secreto';

const DATOS: DatosCorreoRestablecimiento = {
  destinatario: 'docente@colegio.edu.pe',
  nombrePersona: 'Ana Flores',
  enlace: ENLACE,
  vigenciaMinutos: 10,
};

function crear(smtp: boolean) {
  const config = {
    get: (clave: string): string | undefined =>
      smtp
        ? (
            {
              SMTP_HOST: 'smtp.prueba.test',
              SMTP_USER: 'colegio@prueba.test',
              SMTP_PASS: 'clave de aplicacion',
              SMTP_PORT: '465',
            } as Record<string, string>
          )[clave]
        : undefined,
  } as unknown as ConfigService;
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const servicio = new MailService(config, logger as unknown as LoggerService, NOMBRE_DE_PRUEBA);
  return { servicio, logger };
}

/** Todo lo que el servicio escribió en sus registros, en un solo texto. */
function registros(logger: { log: unknown; warn: unknown; error: unknown }): string {
  return JSON.stringify([
    (logger.log as ReturnType<typeof vi.fn>).mock.calls,
    (logger.warn as ReturnType<typeof vi.fn>).mock.calls,
    (logger.error as ReturnType<typeof vi.fn>).mock.calls,
  ]);
}

describe('MailService: correo de restablecimiento', () => {
  beforeEach(() => {
    sendMail.mockReset();
  });

  it('la plantilla trae el nombre, el enlace, el botón y los minutos de vigencia', () => {
    const { servicio } = crear(false);

    const html = servicio.generarPlantillaRestablecimiento(DATOS);

    expect(html).toContain('Ana Flores');
    expect(html).toContain(ENLACE);
    expect(html).toContain('Restablecer contraseña');
    expect(html).toContain('10 minutos');
    expect(html).toContain('solo puede usarse una vez');
    expect(html).toContain('ignore este correo');
  });

  it('la plantilla escapa el HTML del nombre', () => {
    const { servicio } = crear(false);

    const html = servicio.generarPlantillaRestablecimiento({
      ...DATOS,
      nombrePersona: '<script>alert(1)</script>',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('sin SMTP responde éxito simulado y su registro nombra al destinatario pero no el enlace ni el token', async () => {
    const { servicio, logger } = crear(false);

    const resultado = await servicio.enviarRestablecimiento(DATOS);

    expect(resultado.exito).toBe(true);
    expect(resultado.mensajeId).toContain('sandbox-');
    const texto = registros(logger);
    expect(texto).toContain('docente@colegio.edu.pe');
    expect(texto).not.toContain('abc123TOKEN_secreto');
    expect(texto).not.toContain('restablecer-contrasena?token');
  });

  it('con SMTP envía al destinatario con el asunto y el enlace en el cuerpo, sin registrar el token', async () => {
    sendMail.mockResolvedValue({ messageId: 'mensaje-1' });
    const { servicio, logger } = crear(true);

    const resultado = await servicio.enviarRestablecimiento(DATOS);

    expect(resultado).toEqual({ exito: true, mensajeId: 'mensaje-1' });
    const enviado = sendMail.mock.calls[0][0] as { to: string; subject: string; html: string };
    expect(enviado.to).toBe('docente@colegio.edu.pe');
    expect(enviado.subject).toBe(
      'Restablecimiento de contraseña - Colegio de Educación Secundaria',
    );
    expect(enviado.html).toContain(ENLACE);
    expect(registros(logger)).not.toContain('abc123TOKEN_secreto');
  });

  it('un fallo del servidor de correo se devuelve como resultado y no se lanza', async () => {
    sendMail.mockRejectedValue(new Error('conexión rechazada'));
    const { servicio, logger } = crear(true);

    const resultado = await servicio.enviarRestablecimiento(DATOS);

    expect(resultado).toEqual({ exito: false, error: 'conexión rechazada' });
    expect(registros(logger)).not.toContain('abc123TOKEN_secreto');
  });
});
