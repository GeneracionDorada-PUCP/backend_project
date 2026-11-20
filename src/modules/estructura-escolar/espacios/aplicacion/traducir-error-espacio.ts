import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CodigoErrorEspacio } from '../dominio/errores/codigo-error-espacio.js';
import { ErrorEspacio } from '../dominio/errores/error-espacio.js';

/**
 * Convierte un error del dominio de los espacios en la excepción HTTP que corresponde, conservando el
 * código y el detalle en la respuesta. Cualquier otro error se devuelve sin cambios.
 *
 * Uso: `throw traducirErrorEspacio(error)`.
 */
export function traducirErrorEspacio(error: unknown): Error {
  if (!(error instanceof ErrorEspacio)) {
    return error instanceof Error ? error : new Error(String(error));
  }

  const respuesta = { message: error.message, codigo: error.codigo, detalle: error.detalle };

  switch (error.codigo) {
    case CodigoErrorEspacio.ESPACIO_DATOS_INVALIDOS:
      return new BadRequestException(respuesta);
    case CodigoErrorEspacio.ESPACIO_NO_ENCONTRADO:
      return new NotFoundException(respuesta);
    default:
      return new ConflictException(respuesta);
  }
}
