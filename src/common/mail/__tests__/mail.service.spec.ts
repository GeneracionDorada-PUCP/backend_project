/**
 * @fileoverview Pruebas unitarias para el servicio transversal de envío de correos.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Valida la generación de plantillas HTML y el registro de correos despachados.
 */
import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { LoggerService } from '../../logger/logger.service.js';
import { MailService } from '../mail.service.js';

/** Doble del nombre de la institución: estas pruebas no dependen de la base de datos. */
const NOMBRE_DE_PRUEBA = { obtener: () => Promise.resolve('Colegio San Martín') } as never;

describe('MailService: Envío de correos y plantillas', () => {
  const configService = {
    get: vi.fn().mockImplementation((key: string) => {
      if (key === 'FRONTEND_URL') {
        return 'https://colegio.edu.pe';
      }
      return undefined;
    }),
  } as unknown as ConfigService;

  const loggerService = {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  } as unknown as LoggerService;

  it('genera la plantilla HTML con los datos correctos de la persona', () => {
    const servicio = new MailService(configService, loggerService, NOMBRE_DE_PRUEBA);

    const html = servicio.generarPlantillaCredenciales({
      destinatario: 'docente@colegio.edu.pe',
      nombrePersona: 'Ana Flores',
      correoAcceso: 'docente@colegio.edu.pe',
      contrasenaTemporal: 'Tmp#12345678',
      rol: 'Docente',
    });

    expect(html).toContain('Ana Flores');
    expect(html).toContain('docente@colegio.edu.pe');
    expect(html).toContain('Tmp#12345678');
    expect(html).toContain('Docente');
    expect(html).toContain('Le damos una cordial bienvenida');
  });

  it('opera en modo sandbox cuando no hay SMTP configurado y registra el correo', async () => {
    const servicio = new MailService(configService, loggerService, NOMBRE_DE_PRUEBA);

    const resultado = await servicio.enviarCredencialesIniciales({
      destinatario: 'apoderado@colegio.edu.pe',
      nombrePersona: 'Carlos Pérez',
      correoAcceso: 'apoderado@colegio.edu.pe',
      contrasenaTemporal: 'Clave#987654',
      rol: 'Apoderado',
    });

    expect(resultado.exito).toBe(true);
    expect(resultado.mensajeId).toContain('sandbox-');
    expect(servicio.obtenerUltimoCorreo()?.destinatario).toBe('apoderado@colegio.edu.pe');

    servicio.limpiarUltimoCorreo();
    expect(servicio.obtenerUltimoCorreo()).toBeNull();
  });
});
