import { CodigoErrorHorario } from './codigo-error-horario.js';

/**
 * @description Error del dominio de horarios. Lleva un código estable para que la capa de
 * aplicación decida la respuesta y, opcionalmente, un detalle con los datos del conflicto.
 */
export class ErrorHorario extends Error {
  constructor(
    readonly codigo: CodigoErrorHorario,
    mensaje: string,
    readonly detalle?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorHorario';
  }
}
