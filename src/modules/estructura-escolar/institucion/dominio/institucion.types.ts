/**
 * @description Datos requeridos para registrar una institución educativa
 */
export interface DatosRegistroInstitucion {
  /** Nombre oficial de la institución */
  nombre: string;
  /** Código modular único asignado por el MINEDU */
  codigoModular: string;
  /** Dirección física de la institución */
  direccion?: string;
  /** Teléfono de contacto */
  telefono?: string;
  /** Correo electrónico institucional */
  correo?: string;
}

/**
 * @description Datos parciales para actualizar una institución educativa
 */
export type DatosActualizacionInstitucion = Partial<DatosRegistroInstitucion>;

/**
 * @description Filtros de consulta para listado de instituciones
 */
export interface FiltroInstitucion {
  /** Búsqueda por nombre o código modular */
  buscar?: string;
}
