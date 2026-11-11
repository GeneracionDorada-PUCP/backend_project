import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from './prisma.service.js';

/** Un servicio con la conexión y las consultas de calentamiento simuladas. */
function crear() {
  const servicio = new PrismaService();
  const conectar = vi.spyOn(servicio, '$connect').mockResolvedValue();
  const consultas: Array<() => void> = [];
  const consultar = vi
    .spyOn(servicio, '$queryRaw')
    .mockImplementation(
      () => new Promise<never>((resolver) => consultas.push(() => resolver([] as never))) as never,
    );
  return { servicio, conectar, consultar, terminarConsultas: () => consultas.forEach((c) => c()) };
}

describe('PrismaService: conexiones listas al arrancar', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('después de conectar abre varias conexiones a la vez, antes de la primera petición', async () => {
    const { servicio, consultar, terminarConsultas } = crear();

    const arranque = servicio.onModuleInit();
    await vi.waitFor(() => expect(consultar).toHaveBeenCalledTimes(4));
    terminarConsultas();
    await arranque;

    expect(consultar).toHaveBeenCalledTimes(4);
  });

  it('no sigue si no pudo conectar y deja el mensaje del error sin impedir el arranque', async () => {
    const { servicio, conectar, consultar } = crear();
    conectar.mockRejectedValue(new Error('sin red'));
    const registrar = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(servicio.onModuleInit()).resolves.toBeUndefined();

    expect(consultar).not.toHaveBeenCalled();
    expect(registrar).toHaveBeenCalledWith('No se pudo conectar con la base de datos: sin red');
  });

  it('si falla el calentamiento tampoco impide el arranque', async () => {
    const { servicio, consultar } = crear();
    consultar.mockRejectedValue(new Error('conexión rechazada'));
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(servicio.onModuleInit()).resolves.toBeUndefined();
  });
});
