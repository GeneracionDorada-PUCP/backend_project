import { CodigoErrorConfiguracion } from './codigo-error-configuracion.js';

/**
 * @description Error del dominio de la jornada escolar. Lleva un código estable para que la capa
 * de aplicación decida la respuesta y, opcionalmente, un detalle con los datos del conflicto. Los
 * métodos estáticos concentran los mensajes que se muestran al usuario.
 */
export class ErrorConfiguracion extends Error {
  constructor(
    readonly codigo: CodigoErrorConfiguracion,
    mensaje: string,
    readonly detalle?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorConfiguracion';
  }

  static anioNoEncontrado(): ErrorConfiguracion {
    return new ErrorConfiguracion(
      CodigoErrorConfiguracion.ANIO_NO_ENCONTRADO,
      'El año escolar no existe.',
    );
  }

  static jornadaNoConfigurada(): ErrorConfiguracion {
    return new ErrorConfiguracion(
      CodigoErrorConfiguracion.JORNADA_NO_CONFIGURADA,
      'Aún no hay una jornada configurada para este año escolar',
    );
  }

  static jornadaInvalida(mensaje: string): ErrorConfiguracion {
    return new ErrorConfiguracion(CodigoErrorConfiguracion.JORNADA_INVALIDA, mensaje);
  }

  static anioCerrado(): ErrorConfiguracion {
    return new ErrorConfiguracion(
      CodigoErrorConfiguracion.ANIO_CERRADO,
      'El año escolar está cerrado y no se puede modificar.',
    );
  }

  static clasesIniciadas(fechaInicio: string): ErrorConfiguracion {
    return new ErrorConfiguracion(
      CodigoErrorConfiguracion.CLASES_INICIADAS,
      `Las clases de este año iniciaron el ${fechaInicio}; la jornada ya no se puede modificar.`,
      { fechaInicio },
    );
  }

  static franjaEnUso(horariosArmados: number, orden: number | undefined): ErrorConfiguracion {
    return new ErrorConfiguracion(
      CodigoErrorConfiguracion.FRANJA_EN_USO,
      `No se puede reducir la cantidad de horas pedagógicas: ${horariosArmados} horarios ya usan la hora ${orden ?? ''}.`,
      { horariosArmados, orden },
    );
  }
}
