import { EstadoAnioEscolar } from '../modelo/estado-anio-escolar.js';
/** Sección de un grado en un año, con los datos que el armado necesita mostrar y validar. */
export interface SeccionResumen {
  id: string;
  nombre: string;
  gradoId: string;
  gradoNombre: string;
  anioEscolarId: string;
  estadoAnio: EstadoAnioEscolar;
  aforo: number;
  /** Aula base de la sección; ausente o null si todavía no tiene. */
  aulaBase?: AulaBase | null;
}

/** Aula base de una sección: el espacio donde recibe sus clases cuando no tienen espacio propio. */
export interface AulaBase {
  id: string;
  nombre: string;
  capacidad: number;
}

/** Espacio (aula o sala) con lo que el armado necesita para ofrecerlo y validarlo. */
export interface EspacioResumen {
  id: string;
  nombre: string;
  tipo: string;
  capacidad: number;
  activo: boolean;
}

/** Docente con el nombre a mostrar. */
export interface DocenteResumen {
  id: string;
  nombre: string;
  /** False cuando el docente fue desactivado o dado de baja: ya no puede dictar clases. */
  disponible: boolean;
}
