import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CodigoErrorConfiguracion } from '../dominio/errores/codigo-error-configuracion.js';
import { ErrorConfiguracion } from '../dominio/errores/error-configuracion.js';

/**
 * Convierte un error del dominio de la jornada en la excepción HTTP que corresponde, conservando el
 * código y el detalle en la respuesta. Cualquier otro error se devuelve sin cambios.
 *
 * Uso: `throw traducirErrorConfiguracion(error)`.
 */
export function traducirErrorConfiguracion(error: unknown): Error {
  if (!(error instanceof ErrorConfiguracion)) {
    return error instanceof Error ? error : new Error(String(error));
  }

  const respuesta = { message: error.message, codigo: error.codigo, detalle: error.detalle };

  switch (error.codigo) {
    case CodigoErrorConfiguracion.JORNADA_INVALIDA:
      return new BadRequestException(respuesta);
    case CodigoErrorConfiguracion.ANIO_NO_ENCONTRADO:
    case CodigoErrorConfiguracion.JORNADA_NO_CONFIGURADA:
      return new NotFoundException(respuesta);
    default:
      return new ConflictException(respuesta);
  }
}
