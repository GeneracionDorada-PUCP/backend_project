import { CodigoErrorAsistencia } from './codigo-error-asistencia.js';

/**
 * @description Error del dominio de la asistencia diaria. Lleva un código estable para que la capa
 * de aplicación decida la respuesta y, opcionalmente, un detalle con los datos del conflicto. Los
 * métodos estáticos concentran los mensajes que se muestran al usuario.
 */
export class ErrorAsistencia extends Error {
  constructor(
    readonly codigo: CodigoErrorAsistencia,
    mensaje: string,
    readonly detalle?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorAsistencia';
  }

  static sinSeccionTutor(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.SIN_SECCION_TUTOR,
      'No tiene una sección asignada como tutor en el año escolar activo.',
    );
  }

  static sinClasesHoy(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.SIN_CLASES_HOY,
      'No hay clases los sábados y domingos.',
    );
  }

  static registroYaExiste(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.REGISTRO_YA_EXISTE,
      'La asistencia de hoy ya fue registrada.',
    );
  }

  static registroNoExiste(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.REGISTRO_NO_EXISTE,
      'Todavía no se registró la asistencia de hoy.',
    );
  }

  static alumnosIncompletos(faltan: string[], sobran: string[]): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS,
      'La lista debe incluir a todos los alumnos de la sección, una sola vez.',
      { faltan, sobran },
    );
  }

  static matriculaAjena(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.MATRICULA_AJENA,
      'La matrícula indicada no pertenece a la sección.',
    );
  }

  static estadoObligatorio(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.ESTADO_OBLIGATORIO,
      'Debe indicar el estado del alumno.',
    );
  }

  static seccionSinAlumnos(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.SECCION_SIN_ALUMNOS,
      'La sección no tiene alumnos con matrícula confirmada.',
    );
  }

  static fechaInvalida(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.FECHA_INVALIDA,
      'La fecha indicada no es válida.',
    );
  }
}
