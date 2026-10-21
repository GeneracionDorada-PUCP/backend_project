import { condicion_nivel_logro, tipo_registro } from '@prisma/client';

export { condicion_nivel_logro, tipo_registro };

/** Nota mínima de la escala vigesimal */
export const NOTA_MINIMA_ESCALA = 0;

/** Nota máxima de la escala vigesimal */
export const NOTA_MAXIMA_ESCALA = 20;

/** Último paso del asistente de configuración académica */
export const PASO_MAXIMO_ASISTENTE = 3;

/**
 * @description Rango de notas vigesimales que se le asigna a un nivel de logro
 */
export interface RangoEquivalencia {
  /** Identificador (UUID) del nivel de logro (AD, A, B o C) */
  nivelLogroId: string;
  /** Nota mínima del rango (incluida) */
  valorMinimo: number;
  /** Nota máxima del rango (incluida) */
  valorMaximo: number;
}

/**
 * @description Datos del catálogo de niveles de logro que necesita la validación de la tabla
 */
export interface NivelLogroCatalogo {
  id: string;
  nombre: string;
  /** Valor ordinal interno: C = 1, B = 2, A = 3, AD = 4 */
  valorOrdinal: number;
  condicion: condicion_nivel_logro;
}

/**
 * @description Datos para guardar el régimen de calificación de un año escolar
 */
export interface DatosGuardarConfiguracionEvaluacion {
  /** Régimen elegido para todos los grados del año escolar */
  tipoRegistro: tipo_registro;
  /** Tabla de equivalencias; obligatoria solo si el régimen es cuantitativo */
  equivalencias?: RangoEquivalencia[];
  /** Último paso del asistente que el director completó (1 a 3) */
  idStep?: number;
}
