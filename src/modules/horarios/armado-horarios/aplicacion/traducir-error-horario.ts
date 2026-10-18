import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CodigoErrorHorario } from '../dominio/errores/codigo-error-horario.js';
import { ErrorHorario } from '../dominio/errores/error-horario.js';

/**
 * Convierte un error del dominio de horarios en la excepción HTTP que corresponde, conservando el
 * código y el detalle del conflicto en la respuesta. Cualquier otro error se devuelve sin cambios.
 *
 * Uso: `throw traducirErrorHorario(error)`.
 */
export function traducirErrorHorario(error: unknown): Error {
  if (!(error instanceof ErrorHorario)) {
    return error instanceof Error ? error : new Error(String(error));
  }

  const respuesta = { message: error.message, codigo: error.codigo, detalle: error.detalle };

  switch (error.codigo) {
    case CodigoErrorHorario.FRANJA_INVALIDA:
    case CodigoErrorHorario.BLOQUES_NO_CONTIGUOS:
    case CodigoErrorHorario.CELDA_VACIA:
      return new BadRequestException(respuesta);
    case CodigoErrorHorario.ASIGNACION_INEXISTENTE:
      return new NotFoundException(respuesta);
    default:
      return new ConflictException(respuesta);
  }
}
