/** Estado con el que se marca a un alumno en un día. */
export type EstadoAsistencia = 'PRESENTE' | 'TARDANZA' | 'AUSENTE';

export interface SeccionDelTutor {
  id: string;
  nombre: string;
  grado: string;
  /** Primer día del año escolar de la sección, `AAAA-MM-DD`. */
  anioInicio: string;
  /** Último día del año escolar de la sección, `AAAA-MM-DD`. */
  anioFin: string;
  /** El perfil de docente del tutor está activo; un tutor inactivo (por ejemplo, de licencia) no registra asistencia. */
  tutorActivo: boolean;
}

/** Alumno con matrícula confirmada en la sección. */
export interface AlumnoConfirmado {
  matriculaId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  dni: string;
}
