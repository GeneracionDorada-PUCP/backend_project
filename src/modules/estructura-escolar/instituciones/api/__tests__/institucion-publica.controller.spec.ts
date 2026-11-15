/**
 * @description Endpoint público con el nombre de la institución: sin sesión, solo el nombre y un 404
 * cuando todavía no hay ninguna institución registrada.
 */
import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { InstitucionPublicaController } from '../institucion-publica.controller.js';

function crear(nombre: string | null) {
  const nombreInstitucion = { obtener: vi.fn().mockResolvedValue(nombre) };
  return new InstitucionPublicaController(nombreInstitucion as never);
}

describe('InstitucionPublicaController', () => {
  it('devuelve únicamente el nombre', async () => {
    const respuesta = await crear('Colegio San Martín').obtener();

    expect(respuesta).toEqual({ nombre: 'Colegio San Martín' });
  });

  it('responde 404 si todavía no hay una institución registrada', async () => {
    await expect(crear(null).obtener()).rejects.toThrow(NotFoundException);
  });

  it('es público: ni la clase ni el método llevan guardas', () => {
    expect(Reflect.getMetadata('__guards__', InstitucionPublicaController)).toBeUndefined();
    // Nest guarda las guardas de un método sobre la propia función, no sobre el prototipo.
    const metodo = Object.getOwnPropertyDescriptor(
      InstitucionPublicaController.prototype,
      'obtener',
    )?.value as object;
    expect(Reflect.getMetadata('__guards__', metodo)).toBeUndefined();
  });

  it('se publica bajo /publico/institucion, para no chocar con /institucion/:id', () => {
    expect(Reflect.getMetadata('path', InstitucionPublicaController)).toBe('publico/institucion');
  });
});
