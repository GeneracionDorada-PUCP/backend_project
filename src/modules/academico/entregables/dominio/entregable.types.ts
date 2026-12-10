import { estado_entregable } from '@prisma/client';

export { estado_entregable };

/**
 * @description Datos requeridos para registrar un entregable académico
 */
export interface DatosRegistroEntregable {
  /** Identificador único (UUID) de la asignación de curso */
  asignacionCursoId?: string;
  /** Alias legado en snake_case para compatibilidad */
  asignacion_curso_id?: string;

  /** Identificador único (UUID) del periodo académico */
  periodoAcademicoId?: string;
  /** Alias legado en snake_case para compatibilidad */
  periodo_academico_id?: string;

  /** Identificador único (UUID) de la competencia asociada (opcional) */
  competenciaId?: string | null;
  /** Alias legado en snake_case para compatibilidad */
  competencia_id?: string | null;
  /** Todas las competencias del entregable; la primera es la principal (opcional) */
  competenciasIds?: string[];

  /** Identificador único (UUID) del entregable padre en jerarquía recursiva (opcional) */
  entregablePadreId?: string | null;
  /** Alias legado en snake_case para compatibilidad */
  entregable_padre_id?: string | null;

  /** Título o nombre descriptivo del entregable */
  titulo: string;

  /** Descripción detallada o consigna del entregable (obligatoria) */
  descripcion: string;

  /** Fecha y hora límite de entrega (opcional) */
  fechaLimite?: Date | string | null;
  /** Alias legado en snake_case para compatibilidad */
  fecha_limite?: Date | string | null;

  /** Peso porcentual del entregable en el componente (0 a 100) */
  pesoComponente: number;
  /** Alias legado en snake_case para compatibilidad */
  peso_componente?: number;

  /** Estado del entregable: BORRADOR, HABILITADO o CERRADO */
  estado?: estado_entregable;
}

/**
 * @description Datos parciales para actualizar un entregable académico
 */
export type DatosActualizacionEntregable = Partial<DatosRegistroEntregable>;

/**
 * @description Filtros de consulta para listado de entregables
 */
export interface FiltroEntregable {
  /** Filtrar por asignación de curso */
  asignacionCursoId?: string;
  /** Filtrar por periodo académico */
  periodoAcademicoId?: string;
  /** Filtrar por competencia */
  competenciaId?: string;
  /** Filtrar por entregable padre */
  entregablePadreId?: string;
  /** Filtrar solo entregables principales / padre (entregable_padre_id = null) */
  soloPadres?: boolean;
  /** Filtrar por estado */
  estado?: estado_entregable;
  /** Búsqueda por término en título o descripción */
  buscar?: string;
}
