/** Tipos de espacio que el colegio puede registrar (los mismos del tipo `tipo_espacio` de la base). */
export const TIPOS_ESPACIO = [
  'AULA',
  'LABORATORIO',
  'SALA_DE_COMPUTO',
  'SALA_DE_MUSICA',
  'TALLER',
  'AUDITORIO',
  'CANCHA',
  'OTRO',
] as const;

export type TipoEspacio = (typeof TIPOS_ESPACIO)[number];

/** Capacidad máxima que se acepta para un espacio. */
export const CAPACIDAD_MAXIMA = 500;

/** Largo mínimo y máximo del nombre y largo máximo de la descripción. */
export const NOMBRE_MINIMO = 2;
export const NOMBRE_MAXIMO = 100;
export const DESCRIPCION_MAXIMA = 500;

/** Aula o sala física del colegio. */
export interface Espacio {
  id: string;
  nombre: string;
  tipo: TipoEspacio;
  descripcion: string | null;
  capacidad: number;
  activo: boolean;
  fechaCreacion: Date;
  fechaModificacion: Date;
}

/** Datos que el usuario escribe al agregar o modificar un espacio, ya validados y normalizados. */
export interface DatosEspacio {
  nombre: string;
  tipo: TipoEspacio;
  descripcion: string | null;
  capacidad: number;
}

/** Filtros del listado; sin filtro se devuelven todos. */
export interface FiltroEspacios {
  activo?: boolean;
  tipo?: TipoEspacio;
}

/** Sección que usa el espacio como aula base. */
export interface SeccionDelEspacio {
  id: string;
  nombre: string;
  gradoNombre: string;
  anio: number;
}

/** Dónde se usa un espacio en los años que no están cerrados. */
export interface UsoEspacio {
  secciones: SeccionDelEspacio[];
  clases: number;
}

/** Sección cuyo aforo supera una capacidad que se quiere asignar a su aula base. */
export interface SeccionExcedida {
  nombre: string;
  gradoNombre: string;
  anio: number;
  aforo: number;
}
