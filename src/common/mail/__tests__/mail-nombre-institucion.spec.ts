/**
 * @description El nombre que llevan los correos (cabecera, pie y remitente) sale de la institución
 * registrada en la base de datos, no de un texto fijo; si no se puede leer, se usa «Colegio» y el
 * correo sale igual.
 */
import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../logger/logger.service.js';
import { MailService } from '../mail.service.js';

const sendMail = vi.fn();
vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail })) },
}));

const CREDENCIALES = {
  destinatario: 'docente@colegio.edu.pe',
  nombrePersona: 'Ana Flores',
  rol: 'Docente',
  correoAcceso: 'ana.flores@colegio.edu.pe',
  contrasenaTemporal: 'Temporal2026!',
};

const RESTABLECIMIENTO = {
  destinatario: 'docente@colegio.edu.pe',
  nombrePersona: 'Ana Flores',
  enlace: 'https://colegio.edu.pe/restablecer-contrasena?token=abc',
  vigenciaMinutos: 10,
};

function crear(opciones: {
  smtp?: boolean;
  smtpFrom?: string;
  nombre?: () => Promise<string | null>;
}) {
  const valores: Record<string, string> = opciones.smtp
    ? {
        SMTP_HOST: 'smtp.prueba.test',
        SMTP_USER: 'colegio@prueba.test',
        SMTP_PASS: 'clave',
        SMTP_PORT: '465',
        ...(opciones.smtpFrom ? { SMTP_FROM: opciones.smtpFrom } : {}),
      }
    : {};
  const config = {
    get: (clave: string): string | undefined => valores[clave],
  } as unknown as ConfigService;
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const obtener = vi.fn(opciones.nombre ?? (() => Promise.resolve('Colegio San Martín')));
  const servicio = new MailService(
    config,
    logger as unknown as LoggerService,
    { obtener } as never,
  );
  return { servicio, obtener };
}

describe('MailService: el nombre de la institución en los correos', () => {
  beforeEach(() => {
    sendMail.mockReset();
    sendMail.mockResolvedValue({ messageId: 'id-1' });
  });

  it('las plantillas llevan el nombre en la cabecera y en el pie, y ya no el texto fijo', () => {
    const { servicio } = crear({});

    const html = [
      servicio.generarPlantillaCredenciales(CREDENCIALES, 'Colegio San Martín'),
      servicio.generarPlantillaRestablecimiento(RESTABLECIMIENTO, 'Colegio San Martín'),
    ];

    for (const cuerpo of html) {
      expect(cuerpo).toContain('Sistema de Gestión Escolar - Colegio San Martín');
      expect(cuerpo).toContain(
        '<strong>Dirección Académica y Administrativa</strong><br>Colegio San Martín',
      );
      expect(cuerpo).not.toContain('La Generación Dorada');
    }
  });

  it('sin nombre en el parámetro, las plantillas usan «Colegio»', () => {
    const { servicio } = crear({});

    expect(servicio.generarPlantillaCredenciales(CREDENCIALES)).toContain(
      'Sistema de Gestión Escolar - Colegio</h1>',
    );
    expect(servicio.generarPlantillaRestablecimiento(RESTABLECIMIENTO)).toContain(
      'Sistema de Gestión Escolar - Colegio</h1>',
    );
  });

  it('un nombre con caracteres de HTML sale escapado y no rompe la plantilla', () => {
    const { servicio } = crear({});

    const html = servicio.generarPlantillaCredenciales(CREDENCIALES, 'Colegio <Santa & "Rosa">');

    expect(html).toContain('Colegio &lt;Santa &amp; &quot;Rosa&quot;&gt;');
    expect(html).not.toContain('<Santa');
  });

  it('el correo de credenciales sale con el nombre de la base y el remitente lo lleva', async () => {
    const { servicio } = crear({ smtp: true });

    const resultado = await servicio.enviarCredencialesIniciales(CREDENCIALES);

    expect(resultado.exito).toBe(true);
    const enviado = sendMail.mock.calls[0]![0] as { from: string; html: string };
    expect(enviado.from).toBe('"Colegio San Martín" <colegio@prueba.test>');
    expect(enviado.html).toContain('Sistema de Gestión Escolar - Colegio San Martín');
  });

  it('el correo de restablecimiento sale con el nombre de la base y el remitente lo lleva', async () => {
    const { servicio } = crear({ smtp: true });

    await servicio.enviarRestablecimiento(RESTABLECIMIENTO);

    const enviado = sendMail.mock.calls[0]![0] as { from: string; html: string };
    expect(enviado.from).toBe('"Colegio San Martín" <colegio@prueba.test>');
    expect(enviado.html).toContain('Colegio San Martín');
  });

  it('si hay SMTP_FROM, el remitente es ese y no el armado con el nombre', async () => {
    const { servicio } = crear({ smtp: true, smtpFrom: 'Secretaría <secretaria@colegio.test>' });

    await servicio.enviarRestablecimiento(RESTABLECIMIENTO);

    const enviado = sendMail.mock.calls[0]![0] as { from: string };
    expect(enviado.from).toBe('Secretaría <secretaria@colegio.test>');
  });

  it('si la base falla justo al enviar, el correo sale igual con «Colegio»', async () => {
    const { servicio } = crear({
      smtp: true,
      nombre: () => Promise.reject(new Error('base caída')),
    });

    const resultado = await servicio.enviarCredencialesIniciales(CREDENCIALES);

    expect(resultado.exito).toBe(true);
    const enviado = sendMail.mock.calls[0]![0] as { from: string; html: string };
    expect(enviado.from).toBe('"Colegio" <colegio@prueba.test>');
    expect(enviado.html).toContain('Sistema de Gestión Escolar - Colegio</h1>');
  });

  it('si todavía no hay institución registrada, usa «Colegio»', async () => {
    const { servicio } = crear({ smtp: true, nombre: () => Promise.resolve(null) });

    await servicio.enviarRestablecimiento(RESTABLECIMIENTO);

    const enviado = sendMail.mock.calls[0]![0] as { from: string };
    expect(enviado.from).toBe('"Colegio" <colegio@prueba.test>');
  });

  it('un nombre con comillas dobles no rompe el remitente', async () => {
    const { servicio } = crear({
      smtp: true,
      nombre: () => Promise.resolve('Colegio "Santa Rosa"'),
    });

    await servicio.enviarRestablecimiento(RESTABLECIMIENTO);

    const enviado = sendMail.mock.calls[0]![0] as { from: string };
    expect(enviado.from).toBe('"Colegio Santa Rosa" <colegio@prueba.test>');
  });

  it('en modo simulado (sin SMTP) no consulta el nombre', async () => {
    const { servicio, obtener } = crear({});

    await servicio.enviarCredencialesIniciales(CREDENCIALES);
    await servicio.enviarRestablecimiento(RESTABLECIMIENTO);

    expect(obtener).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });
});
