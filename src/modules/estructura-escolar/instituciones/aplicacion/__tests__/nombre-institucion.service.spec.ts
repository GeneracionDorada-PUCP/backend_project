/**
 * @description Pruebas del nombre de la institución guardado en memoria: se lee una vez, vence a los
 * 5 minutos, se renueva al invalidarlo y un fallo de lectura no se queda guardado.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NombreInstitucionService, VIGENCIA_NOMBRE_MS } from '../nombre-institucion.service.js';

function crear(lectura: ReturnType<typeof vi.fn>) {
  const prisma = { institucion: { findFirst: lectura } };
  return new NombreInstitucionService(prisma as never);
}

describe('NombreInstitucionService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-15T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('devuelve el nombre de la primera institución ordenada por nombre', async () => {
    const lectura = vi.fn().mockResolvedValue({ nombre: 'Colegio San Martín' });

    const nombre = await crear(lectura).obtener();

    expect(nombre).toBe('Colegio San Martín');
    expect(lectura).toHaveBeenCalledWith({ orderBy: { nombre: 'asc' }, select: { nombre: true } });
  });

  it('dos llamadas seguidas consultan la base una sola vez', async () => {
    const lectura = vi.fn().mockResolvedValue({ nombre: 'Colegio San Martín' });
    const servicio = crear(lectura);

    await servicio.obtener();
    await servicio.obtener();

    expect(lectura).toHaveBeenCalledTimes(1);
  });

  it('antes de los 5 minutos sigue usando la memoria y al cumplirlos consulta de nuevo', async () => {
    const lectura = vi.fn().mockResolvedValue({ nombre: 'Colegio San Martín' });
    const servicio = crear(lectura);
    await servicio.obtener();

    vi.advanceTimersByTime(VIGENCIA_NOMBRE_MS - 1000);
    await servicio.obtener();
    expect(lectura).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    await servicio.obtener();
    expect(lectura).toHaveBeenCalledTimes(2);
  });

  it('tras invalidar, la siguiente llamada consulta de nuevo y trae el nombre nuevo', async () => {
    const lectura = vi
      .fn()
      .mockResolvedValueOnce({ nombre: 'Colegio San Martín' })
      .mockResolvedValueOnce({ nombre: 'Colegio Santa Rosa' });
    const servicio = crear(lectura);
    await servicio.obtener();

    servicio.invalidar();

    expect(await servicio.obtener()).toBe('Colegio Santa Rosa');
  });

  it('con la tabla vacía devuelve null y también lo guarda en memoria', async () => {
    const lectura = vi.fn().mockResolvedValue(null);
    const servicio = crear(lectura);

    expect(await servicio.obtener()).toBeNull();
    expect(await servicio.obtener()).toBeNull();
    expect(lectura).toHaveBeenCalledTimes(1);
  });

  it('si la lectura falla, rechaza y la siguiente llamada vuelve a intentar', async () => {
    const lectura = vi
      .fn()
      .mockRejectedValueOnce(new Error('base caída'))
      .mockResolvedValueOnce({ nombre: 'Colegio San Martín' });
    const servicio = crear(lectura);

    await expect(servicio.obtener()).rejects.toThrow('base caída');
    expect(await servicio.obtener()).toBe('Colegio San Martín');
    expect(lectura).toHaveBeenCalledTimes(2);
  });
});
