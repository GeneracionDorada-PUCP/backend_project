import { estado_politica } from '@prisma/client';

export { estado_politica };

/**
 * @description Datos requeridos para registrar una política de promoción
 */
export interface DatosRegistroPoliticaPromocion {
  /** Nombre descriptivo de la política */
  nombre: string;
  /** Versión normativa o identificador de versión */
  version: string;
  /** Fecha en que entra en vigencia la política */
  fechaVigenciaInicio: Date | string;
  /** Fecha en que finaliza la vigencia de la política (opcional) */
  fechaVigenciaFin?: Date | string | null;
  /** Referencia a la norma legal o documento oficial */
  fuenteNormativa?: string | null;
  /** Estado de vigencia de la política */
  estado?: estado_politica;
}

/**
 * @description Datos parciales para actualizar una política de promoción
 */
export type DatosActualizacionPoliticaPromocion = Partial<DatosRegistroPoliticaPromocion>;

/**
 * @description Filtros de consulta para listado de políticas de promoción
 */
export interface FiltroPoliticaPromocion {
  /** Filtrar por estado de la política (VIGENTE, INACTIVA) */
  estado?: estado_politica;
  /** Búsqueda textual por nombre o versión */
  buscar?: string;
}
