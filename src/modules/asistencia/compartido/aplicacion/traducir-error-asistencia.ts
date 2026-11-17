import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { CodigoErrorAsistencia } from '../dominio/errores/codigo-error-asistencia.js';
import { ErrorAsistencia } from '../dominio/errores/error-asistencia.js';

/**
 * Convierte un error del dominio de la asistencia en la excepción HTTP que corresponde, conservando
 * el código y el detalle en la respuesta. Cualquier otro error se devuelve sin cambios.
 *
 * Uso: `throw traducirErrorAsistencia(error)`.
 */
export function traducirErrorAsistencia(error: unknown): Error {
  if (!(error instanceof ErrorAsistencia)) {
    return error instanceof Error ? error : new Error(String(error));
  }

  const respuesta = { message: error.message, codigo: error.codigo, detalle: error.detalle };

  switch (error.codigo) {
    case CodigoErrorAsistencia.SIN_SECCION_TUTOR:
    case CodigoErrorAsistencia.TUTOR_INACTIVO:
      return new ForbiddenException(respuesta);
    case CodigoErrorAsistencia.REGISTRO_YA_EXISTE:
    case CodigoErrorAsistencia.REGISTRO_NO_EXISTE:
      return new ConflictException(respuesta);
    default:
      return new BadRequestException(respuesta);
  }
}
