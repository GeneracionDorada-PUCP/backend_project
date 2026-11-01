import type { planificarCorreccion } from '../reglas/planificar-correccion.js';
import type {
  AlumnoConfirmado,
  EstadoAsistencia,
  SeccionDelTutor,
} from '../../../compartido/dominio/tipos/asistencia-comun.types.js';

// El registro diario usa estos tres tipos como parte de su vocabulario; viven en `compartido` porque
// el reporte también los necesita.
export type { AlumnoConfirmado, EstadoAsistencia, SeccionDelTutor };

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

/** Lo que hay que escribir al corregir el día: los registros que faltan y los campos que cambian. */
export type PlanCorreccion = ReturnType<typeof planificarCorreccion>;
