import { CodigoErrorAsistencia } from './codigo-error-asistencia.js';

/** Muestra `AAAA-MM-DD` como `dd/mm/aaaa`, el formato con que el usuario lee las fechas. */
function aDiaMesAnio(fecha: string): string {
  return fecha.split('-').reverse().join('/');
}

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

  static tutorInactivo(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.TUTOR_INACTIVO,
      'Su perfil de docente está inactivo: no puede registrar ni consultar la asistencia hasta que la administración lo active.',
    );
  }

  static sinClasesHoy(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.SIN_CLASES_HOY,
      'No hay clases los sábados y domingos.',
    );
  }

  static fueraDelAnio(inicio: string, fin: string): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.FUERA_DEL_ANIO,
      `Hoy está fuera del año escolar (del ${aDiaMesAnio(inicio)} al ${aDiaMesAnio(fin)}); no se puede registrar asistencia.`,
      { inicio, fin },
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

  static periodoInvalido(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.PERIODO_INVALIDO,
      'El periodo indicado no existe en el año escolar activo.',
    );
  }

  /** Mismo código que `periodoSinIniciar`, pero sin hablar de un periodo indicado: nadie indicó ninguno. */
  static sinPeriodosIniciados(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.PERIODO_SIN_INICIAR,
      'Todavía no empezó ningún periodo del año escolar.',
    );
  }

  static periodoSinIniciar(): ErrorAsistencia {
    return new ErrorAsistencia(
      CodigoErrorAsistencia.PERIODO_SIN_INICIAR,
      'El periodo indicado aún no ha empezado.',
    );
  }
}
