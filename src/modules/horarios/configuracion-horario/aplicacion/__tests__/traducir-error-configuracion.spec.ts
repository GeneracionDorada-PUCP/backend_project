import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CodigoErrorConfiguracion } from '../../dominio/errores/codigo-error-configuracion.js';
import { ErrorConfiguracion } from '../../dominio/errores/error-configuracion.js';
import { traducirErrorConfiguracion } from '../traducir-error-configuracion.js';

describe('traducirErrorConfiguracion', () => {
  it.each([
    [CodigoErrorConfiguracion.JORNADA_INVALIDA, BadRequestException, 400],
    [CodigoErrorConfiguracion.ANIO_NO_ENCONTRADO, NotFoundException, 404],
    [CodigoErrorConfiguracion.JORNADA_NO_CONFIGURADA, NotFoundException, 404],
    [CodigoErrorConfiguracion.ANIO_CERRADO, ConflictException, 409],
    [CodigoErrorConfiguracion.CLASES_INICIADAS, ConflictException, 409],
    [CodigoErrorConfiguracion.FRANJA_EN_USO, ConflictException, 409],
  ])('traduce %s a la excepción HTTP %s', (codigo, clase, estado) => {
    const traducido = traducirErrorConfiguracion(
      new ErrorConfiguracion(codigo, 'mensaje', { dato: 1 }),
    );

    expect(traducido).toBeInstanceOf(clase);
    expect((traducido as HttpException).getStatus()).toBe(estado);
    expect((traducido as HttpException).getResponse()).toEqual({
      message: 'mensaje',
      codigo,
      detalle: { dato: 1 },
    });
  });

  it('devuelve sin cambios cualquier otro error', () => {
    const original = new Error('otro');

    expect(traducirErrorConfiguracion(original)).toBe(original);
  });

  it('convierte en Error un valor que no lo es', () => {
    const traducido = traducirErrorConfiguracion('texto');

    expect(traducido).toBeInstanceOf(Error);
    expect(traducido.message).toBe('texto');
  });
});
