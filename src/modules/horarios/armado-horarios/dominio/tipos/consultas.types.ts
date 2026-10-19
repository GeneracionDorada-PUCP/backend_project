/** Estado del año escolar, tal como lo informa Estructura Escolar. */
export type EstadoAnioEscolar = 'POR_ABRIR' | 'ACTIVO' | 'CERRADO';

/** Sección de un grado en un año, con los datos que el armado necesita mostrar y validar. */
export interface SeccionResumen {
  id: string;
  nombre: string;
  gradoId: string;
  gradoNombre: string;
  anioEscolarId: string;
  estadoAnio: EstadoAnioEscolar;
  aforo: number;
}

/** Docente con el nombre a mostrar. */
export interface DocenteResumen {
  id: string;
  nombre: string;
  /** False cuando el docente fue desactivado o dado de baja: ya no puede dictar clases. */
  disponible: boolean;
}
