import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CodigoErrorHorario } from '../../dominio/errores/codigo-error-horario.js';
import { ErrorHorario } from '../../dominio/errores/error-horario.js';
import { traducirErrorHorario } from '../traducir-error-horario.js';

describe('traducirErrorHorario', () => {
  it.each([
    [CodigoErrorHorario.FRANJA_INVALIDA, BadRequestException, 400],
    [CodigoErrorHorario.BLOQUES_NO_CONTIGUOS, BadRequestException, 400],
    [CodigoErrorHorario.CELDA_VACIA, BadRequestException, 400],
    [CodigoErrorHorario.ASIGNACION_INEXISTENTE, NotFoundException, 404],
    [CodigoErrorHorario.CRUCE, ConflictException, 409],
    [CodigoErrorHorario.HORAS_EXCEDIDAS, ConflictException, 409],
    [CodigoErrorHorario.HORARIO_NO_EDITABLE, ConflictException, 409],
    [CodigoErrorHorario.ESTADO_INVALIDO, ConflictException, 409],
    [CodigoErrorHorario.DOCENTE_DISTINTO, ConflictException, 409],
    [CodigoErrorHorario.HORARIO_INCOMPLETO, ConflictException, 409],
  ])('traduce %s a la excepción HTTP %s', (codigo, clase, estado) => {
    const traducido = traducirErrorHorario(new ErrorHorario(codigo, 'mensaje', { dato: 1 }));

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

    expect(traducirErrorHorario(original)).toBe(original);
  });

  it('envuelve un valor que no es un error', () => {
    expect(traducirErrorHorario('texto')).toBeInstanceOf(Error);
  });
});
