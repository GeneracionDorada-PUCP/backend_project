import type { estado_cuenta } from '@prisma/client';
import type { RolTipo } from '../../../../../common/constants/roles.constants.js';
import type { EstadoPersona } from '../../../dominio/estado-persona.js';
import type { DatosFichaPersona } from './repositorio-personas.js';

/** Filtro del listado de administrativos; el rol solo puede ser uno de los dos que lo componen. */
export interface FiltroAdministrativos {
  busqueda?: string;
  rol?: 'Director' | 'Administrador';
}

/** Cuenta con Director o Administrador, con todos sus roles y los datos personales de su ficha. */
export interface FilaAdministrativo extends DatosFichaPersona {
  cuentaId: string;
  correoAcceso: string;
  estadoCuenta: estado_cuenta;
  /** Estado que se muestra, calculado en el servidor. */
  estado: EstadoPersona;
  roles: RolTipo[];
}

/**
 * @description Puerto de lectura de las cuentas con Director o Administrador.
 */
export abstract class RepositorioAdministrativos {
  /**
   * Cuentas con Director o Administrador (en cualquier estado) cuya persona no está eliminada, con todos
   * sus roles; el filtro de rol y la búsqueda (nombres, apellidos, DNI o correo de acceso) se aplican aquí.
   */
  abstract listarAdministrativos(filtro: FiltroAdministrativos): Promise<FilaAdministrativo[]>;
}
