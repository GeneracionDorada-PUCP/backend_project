import { estado_horario } from '@prisma/client';

export { estado_horario };

/**
 * @description Datos requeridos para registrar un horario escolar
 */
export interface DatosRegistroHorario {
  /** Identificador único (UUID) de la sección grado año asociada */
  seccionGradoAnioId?: string;
  /** Alias legado en snake_case para compatibilidad */
  seccion_grado_anio_id?: string;
  /** Identificador único (UUID) del usuario que aprueba el horario (opcional) */
  aprobadoPorId?: string | null;
  /** Alias legado en snake_case para compatibilidad */
  aprobado_por_id?: string | null;
  /** Estado del horario: BORRADOR o PUBLICADO */
  estado?: estado_horario;
  /** Fecha en la que se publica el horario */
  fechaPublicacion?: Date | string | null;
  /** Alias legado en snake_case para compatibilidad */
  fecha_publicacion?: Date | string | null;
}

/**
 * @description Datos parciales para actualizar un horario escolar
 */
export type DatosActualizacionHorario = Partial<DatosRegistroHorario>;

/**
 * @description Filtros de consulta para el listado de horarios
 */
export interface FiltroHorario {
  /** Filtrar por sección grado año */
  seccionGradoAnioId?: string;
  /** Filtrar por estado del horario */
  estado?: estado_horario;
}
