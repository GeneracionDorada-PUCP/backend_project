import { Injectable } from '@nestjs/common';
import { Rol, type RolTipo } from '../../../../common/constants/roles.constants.js';
import {
  RepositorioAdministrativos,
  type FilaAdministrativo,
  type FiltroAdministrativos,
} from '../../personas/dominio/puertos/repositorio-administrativos.js';
import { ESTADOS_CUENTA_ACTIVOS } from '../../personas/dominio/tipos/roles.types.js';

/** Cuentas activas con cada rol; no depende del filtro del listado. */
export interface ResumenAdministrativos {
  directores: number;
  administradores: number;
}

/** Todas las filas que cumplen el filtro y el resumen de cuentas activas. */
export interface ListaAdministrativos {
  items: FilaAdministrativo[];
  resumen: ResumenAdministrativos;
}

/** Cuenta las filas activas (ACTIVA o PENDIENTE) que tienen el rol; las personas eliminadas ya no llegan. */
function contarActivas(filas: readonly FilaAdministrativo[], rol: RolTipo): number {
  return filas.filter(
    (fila) => ESTADOS_CUENTA_ACTIVOS.includes(fila.estadoCuenta) && fila.roles.includes(rol),
  ).length;
}

/**
 * @description Listado de Director y Administradores con su resumen. Con filtro hace una segunda lectura
 * sin filtro para que el resumen no cambie al buscar; sin filtro reutiliza la única lectura.
 */
@Injectable()
export class ListarAdministrativosService {
  constructor(private readonly repositorio: RepositorioAdministrativos) {}

  async listar(filtro: FiltroAdministrativos): Promise<ListaAdministrativos> {
    const items = await this.repositorio.listarAdministrativos(filtro);
    const hayFiltro = Boolean(filtro.busqueda?.trim()) || filtro.rol !== undefined;
    const base = hayFiltro ? await this.repositorio.listarAdministrativos({}) : items;
    return {
      items,
      resumen: {
        directores: contarActivas(base, Rol.DIRECTOR),
        administradores: contarActivas(base, Rol.ADMINISTRADOR),
      },
    };
  }
}
