import { ArgumentsHost, BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../logger/logger.service.js';
import { HttpExceptionFilter } from '../http-exception.filter.js';

function crearAnfitrion() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const anfitrion = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ url: '/api/prueba', method: 'GET', ip: '127.0.0.1' }),
    }),
  } as unknown as ArgumentsHost;
  return { anfitrion, json, status };
}

const logger = { error: vi.fn() } as unknown as LoggerService;

describe('HttpExceptionFilter', () => {
  it('incluye el código y el detalle cuando la excepción los trae', () => {
    const { anfitrion, json, status } = crearAnfitrion();
    const excepcion = new ConflictException({
      message: 'Hay cruces',
      codigo: 'CRUCE',
      detalle: [{ tipo: 'DOCENTE' }],
    });

    new HttpExceptionFilter(logger).catch(excepcion, anfitrion);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Hay cruces',
        codigo: 'CRUCE',
        detalle: [{ tipo: 'DOCENTE' }],
        path: '/api/prueba',
      }),
    );
  });

  it('no agrega código ni detalle cuando la excepción no los trae', () => {
    const { anfitrion, json } = crearAnfitrion();

    new HttpExceptionFilter(logger).catch(new BadRequestException('Dato inválido'), anfitrion);

    const cuerpo = json.mock.calls[0][0] as Record<string, unknown>;
    expect(cuerpo.message).toBe('Dato inválido');
    expect('codigo' in cuerpo).toBe(false);
    expect('detalle' in cuerpo).toBe(false);
  });

  it('sigue ocultando los detalles de los errores inesperados', () => {
    const { anfitrion, json, status } = crearAnfitrion();

    new HttpExceptionFilter(logger).catch(
      new Error('fallo interno con datos sensibles'),
      anfitrion,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(json.mock.calls[0][0])).not.toContain('sensibles');
  });
});
