import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CodigoErrorAsistencia } from '../../dominio/errores/codigo-error-asistencia.js';
import { ErrorAsistencia } from '../../dominio/errores/error-asistencia.js';
import { traducirErrorAsistencia } from '../traducir-error-asistencia.js';

describe('traducirErrorAsistencia', () => {
  it.each([
    [CodigoErrorAsistencia.SIN_SECCION_TUTOR, ForbiddenException, 403],
    [CodigoErrorAsistencia.TUTOR_INACTIVO, ForbiddenException, 403],
    [CodigoErrorAsistencia.REGISTRO_YA_EXISTE, ConflictException, 409],
    [CodigoErrorAsistencia.REGISTRO_NO_EXISTE, ConflictException, 409],
    [CodigoErrorAsistencia.FECHA_INVALIDA, BadRequestException, 400],
    [CodigoErrorAsistencia.SIN_CLASES_HOY, BadRequestException, 400],
    [CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS, BadRequestException, 400],
    [CodigoErrorAsistencia.MATRICULA_AJENA, BadRequestException, 400],
    [CodigoErrorAsistencia.ESTADO_OBLIGATORIO, BadRequestException, 400],
    [CodigoErrorAsistencia.SECCION_SIN_ALUMNOS, BadRequestException, 400],
    [CodigoErrorAsistencia.FUERA_DEL_ANIO, BadRequestException, 400],
    [CodigoErrorAsistencia.PERIODO_INVALIDO, BadRequestException, 400],
    [CodigoErrorAsistencia.PERIODO_SIN_INICIAR, BadRequestException, 400],
  ])('traduce %s a la excepción HTTP %s', (codigo, clase, estado) => {
    const traducido = traducirErrorAsistencia(new ErrorAsistencia(codigo, 'mensaje', { dato: 1 }));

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

    expect(traducirErrorAsistencia(original)).toBe(original);
  });

  it('convierte en Error un valor que no lo es', () => {
    const traducido = traducirErrorAsistencia('texto');

    expect(traducido).toBeInstanceOf(Error);
    expect(traducido.message).toBe('texto');
  });
});
