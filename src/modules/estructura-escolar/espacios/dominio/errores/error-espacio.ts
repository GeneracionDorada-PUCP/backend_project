import type { SeccionExcedida, UsoEspacio } from '../tipos/espacio.types.js';
import { CodigoErrorEspacio } from './codigo-error-espacio.js';

/**
 * @description Error del dominio de los espacios. Lleva un código estable para que la capa de aplicación
 * decida la respuesta y, opcionalmente, un detalle con los datos del conflicto. Los métodos estáticos
 * concentran los mensajes que se muestran al usuario.
 */
export class ErrorEspacio extends Error {
  constructor(
    readonly codigo: CodigoErrorEspacio,
    mensaje: string,
    readonly detalle?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorEspacio';
  }

  static noEncontrado(): ErrorEspacio {
    return new ErrorEspacio(CodigoErrorEspacio.ESPACIO_NO_ENCONTRADO, 'El espacio no existe.');
  }

  static datosInvalidos(mensaje: string): ErrorEspacio {
    return new ErrorEspacio(CodigoErrorEspacio.ESPACIO_DATOS_INVALIDOS, mensaje);
  }

  static nombreDuplicado(nombre: string): ErrorEspacio {
    return new ErrorEspacio(
      CodigoErrorEspacio.ESPACIO_NOMBRE_DUPLICADO,
      'Ya existe un espacio con ese nombre.',
      { nombre },
    );
  }

  static capacidadInsuficiente(secciones: SeccionExcedida[]): ErrorEspacio {
    const primera = secciones[0];
    const detalleSeccion = primera
      ? `el aforo de ${primera.gradoNombre} ${primera.nombre} (${primera.aforo})`
      : 'el aforo de una sección';
    return new ErrorEspacio(
      CodigoErrorEspacio.ESPACIO_CAPACIDAD_INSUFICIENTE,
      `La capacidad no puede ser menor que ${detalleSeccion}, que usa este espacio como aula base.`,
      { secciones },
    );
  }

  static enUso(uso: UsoEspacio): ErrorEspacio {
    return new ErrorEspacio(
      CodigoErrorEspacio.ESPACIO_EN_USO,
      'El espacio está en uso en un año escolar vigente y no se puede desactivar.',
      uso,
    );
  }
}
