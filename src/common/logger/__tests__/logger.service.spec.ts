import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const winston = vi.hoisted(() => {
  interface RegistroSimulado {
    opciones: {
      level?: string;
      transports: Array<{ tipo: string; opciones?: Record<string, unknown> }>;
    };
    info: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    debug: ReturnType<typeof vi.fn>;
    verbose: ReturnType<typeof vi.fn>;
  }
  const creados: RegistroSimulado[] = [];
  return { creados };
});

vi.mock('winston-daily-rotate-file', () => ({}));
vi.mock('winston', () => ({
  createLogger: vi.fn((opciones: (typeof winston.creados)[number]['opciones']) => {
    const registro = {
      opciones,
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
      debug: vi.fn(),
      verbose: vi.fn(),
    };
    winston.creados.push(registro);
    return registro;
  }),
  format: {
    combine: vi.fn((...formatos: unknown[]) => ({ combinados: formatos })),
    timestamp: vi.fn((opciones: unknown) => ({ timestamp: opciones })),
    printf: vi.fn((fn: unknown) => ({ printf: fn })),
  },
  transports: {
    DailyRotateFile: class {
      tipo = 'archivo';
      constructor(public opciones: Record<string, unknown>) {}
    },
    Console: class {
      tipo = 'consola';
    },
  },
}));

import { LoggerService } from '../logger.service.js';

describe('LoggerService', () => {
  const consolaOriginal = { log: console.log, error: console.error, warn: console.warn };

  beforeEach(() => {
    winston.creados.length = 0;
  });

  afterEach(() => {
    console.log = consolaOriginal.log;
    console.error = consolaOriginal.error;
    console.warn = consolaOriginal.warn;
  });

  it('crea cuatro registros: información, errores, advertencias y uno general', () => {
    new LoggerService();

    expect(winston.creados.map((r) => r.opciones.level)).toEqual([
      'info',
      'error',
      'warn',
      undefined,
    ]);
  });

  it('cada registro rota su archivo por día, en su carpeta, y conserva 7 días', () => {
    new LoggerService();

    const archivos = winston.creados.map((r) => {
      const archivo = r.opciones.transports.find((t) => t.tipo === 'archivo');
      return archivo?.opciones;
    });
    expect(archivos).toEqual([
      { filename: 'log/info/info-%DATE%.log', datePattern: 'YYYY-MM-DD', maxFiles: '7d' },
      { filename: 'log/error/error-%DATE%.log', datePattern: 'YYYY-MM-DD', maxFiles: '7d' },
      { filename: 'log/warn/warn-%DATE%.log', datePattern: 'YYYY-MM-DD', maxFiles: '7d' },
      { filename: 'log/all/all-%DATE%.log', datePattern: 'YYYY-MM-DD', maxFiles: '7d' },
    ]);
  });

  it('solo el registro general escribe también en la consola', () => {
    new LoggerService();

    expect(
      winston.creados.map((r) => r.opciones.transports.some((t) => t.tipo === 'consola')),
    ).toEqual([false, false, false, true]);
  });

  it('log, warn y error escriben en su registro y en el general, con el contexto', () => {
    const servicio = new LoggerService();
    const [info, errores, advertencias, general] = winston.creados;

    servicio.log('hola', 'Contexto');
    servicio.warn('ojo', 'Contexto');
    servicio.error('falló', 'pila', 'Contexto');

    expect(info?.info).toHaveBeenCalledWith('hola', { context: 'Contexto' });
    expect(advertencias?.warn).toHaveBeenCalledWith('ojo', { context: 'Contexto' });
    expect(errores?.error).toHaveBeenCalledWith('falló', { stack: 'pila', context: 'Contexto' });
    expect(general?.info).toHaveBeenCalledWith('hola', { context: 'Contexto' });
    expect(general?.warn).toHaveBeenCalledWith('ojo', { context: 'Contexto' });
    expect(general?.error).toHaveBeenCalledWith('falló', { stack: 'pila', context: 'Contexto' });
  });

  it('debug y verbose solo van al registro general', () => {
    const servicio = new LoggerService();
    const [info, , , general] = winston.creados;

    servicio.debug('d', 'C');
    servicio.verbose('v', 'C');

    expect(general?.debug).toHaveBeenCalledWith('d', { context: 'C' });
    expect(general?.verbose).toHaveBeenCalledWith('v', { context: 'C' });
    expect(info?.debug).not.toHaveBeenCalled();
  });

  it('console.log y console.error se redirigen a los registros, y los parámetros se agregan como JSON', () => {
    new LoggerService();
    const [info, errores, , general] = winston.creados;

    console.log('sin parámetros');
    console.log('con parámetros', { a: 1 });
    console.error('falló', { codigo: 7 });

    expect(info?.info).toHaveBeenCalledWith('sin parámetros');
    expect(general?.info).toHaveBeenCalledWith('con parámetros {"a":1}');
    expect(errores?.error).toHaveBeenCalledWith('falló {"codigo":7}');
  });
});
