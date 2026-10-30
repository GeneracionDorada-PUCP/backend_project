export type EstadoAsistencia = 'PRESENTE' | 'TARDANZA' | 'AUSENTE';

/**
 * Relación de una fecha con hoy: fuera del año escolar no se registra nada, los fines de semana no
 * hay clases, y entre los días lectivos solo el de hoy admite registrar y corregir la asistencia.
 */
export type TipoDia = 'FUERA_DEL_ANIO' | 'SIN_CLASES' | 'FUTURO' | 'HOY' | 'PASADO';

/** Primer y último día del año escolar, `AAAA-MM-DD`, ambos incluidos. */
export interface RangoAnioEscolar {
  inicio: string;
  fin: string;
}

export interface SeccionDelTutor {
  id: string;
  nombre: string;
  grado: string;
  /** Primer día del año escolar de la sección, `AAAA-MM-DD`. */
  anioInicio: string;
  /** Último día del año escolar de la sección, `AAAA-MM-DD`. */
  anioFin: string;
}

/** Alumno con matrícula confirmada en la sección. */
export interface AlumnoConfirmado {
  matriculaId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  dni: string;
}

export interface DatosRegistro {
  estado: EstadoAsistencia;
  observacion: string | null;
}

export interface RegistroGuardado extends DatosRegistro {
  matriculaId: string;
}

/** Registro enviado al guardar el día completo. */
export interface RegistroEntrada {
  matriculaId: string;
  estado: EstadoAsistencia;
  observacion?: string | null;
}

/** Cambio enviado al corregir el día: solo trae lo que se modifica. */
export interface CambioEntrada {
  matriculaId: string;
  estado?: EstadoAsistencia;
  observacion?: string | null;
}

export interface AlumnoDelDia extends AlumnoConfirmado {
  registro: DatosRegistro | null;
}

export interface DiaDeAsistencia {
  seccion: SeccionDelTutor;
  fecha: string;
  tipoDia: TipoDia;
  anioEscolar: RangoAnioEscolar;
  editable: boolean;
  registroExiste: boolean;
  alumnos: AlumnoDelDia[];
}
