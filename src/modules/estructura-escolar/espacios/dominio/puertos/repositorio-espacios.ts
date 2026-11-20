import type {
  DatosEspacio,
  Espacio,
  FiltroEspacios,
  SeccionExcedida,
  UsoEspacio,
} from '../tipos/espacio.types.js';

/**
 * @description Puerto de persistencia de los espacios (aulas y salas) y de las consultas que las reglas
 * necesitan para saber dónde se usan.
 */
export abstract class RepositorioEspacios {
  /** Lista los espacios que cumplen el filtro, ordenados por nombre. */
  abstract listar(filtro: FiltroEspacios): Promise<Espacio[]>;

  /** Devuelve el espacio, o `null` si no existe. */
  abstract obtener(id: string): Promise<Espacio | null>;

  /**
   * Indica si ya hay un espacio con ese nombre. Recibe la clave del nombre (`claveDeNombre`), así que no
   * distingue mayúsculas, tildes ni espacios repetidos.
   *
   * @param excluirId Espacio que no cuenta, para poder editarlo sin chocar consigo mismo.
   */
  abstract existeNombre(clave: string, excluirId?: string): Promise<boolean>;

  /** @throws ErrorEspacio `ESPACIO_NOMBRE_DUPLICADO` si otro espacio ya tiene el nombre. */
  abstract crear(datos: DatosEspacio): Promise<Espacio>;

  /** @throws ErrorEspacio `ESPACIO_NO_ENCONTRADO` o `ESPACIO_NOMBRE_DUPLICADO`. */
  abstract actualizar(id: string, datos: DatosEspacio): Promise<Espacio>;

  /** @throws ErrorEspacio `ESPACIO_NO_ENCONTRADO` si no existe. */
  abstract cambiarActivo(id: string, activo: boolean): Promise<Espacio>;

  /** Secciones que lo tienen como aula base y clases que lo usan, en años que no están cerrados. */
  abstract usoEnAniosVigentes(id: string): Promise<UsoEspacio>;

  /** Secciones con ese aula base, en años no cerrados, cuyo aforo supera la capacidad indicada. */
  abstract seccionesQueExcedenCapacidad(id: string, capacidad: number): Promise<SeccionExcedida[]>;
}
