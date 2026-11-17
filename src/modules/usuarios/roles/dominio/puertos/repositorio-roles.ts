import type { estado_cuenta } from '@prisma/client';
import type { RolTipo } from '../../../../../common/constants/roles.constants.js';
import type { ContextoRoles, PerfilGestionado } from '../tipos/roles.types.js';
import type { EstadoPersona } from '../../../dominio/estado-persona.js';

/** Persona con su cuenta de acceso (si la tiene) y la situación que las reglas de roles necesitan. */
export interface EstadoPersonaRoles {
  personaId: string;
  nombre: string;
  cuentaId: string | null;
  correoAcceso: string | null;
  estadoCuenta: estado_cuenta | null;
  contexto: ContextoRoles;
  /** Ids de los cursos que podía enseñar el docente dado de baja; vacío si no hay un perfil dado de baja. */
  cursosAnteriores: string[];
}

/**
 * Cambio de roles que el adaptador escribe en una sola transacción. `perfilesAActivar` se crean si la
 * persona nunca los tuvo o se reactivan si fueron dados de baja; `perfilesADarDeBaja` se dan de baja
 * de forma lógica. `cursosIds` solo se usa si se crea o reactiva el perfil de docente.
 */
export interface CambioDeRoles {
  agregar: readonly RolTipo[];
  quitar: readonly RolTipo[];
  perfilesAActivar: readonly PerfilGestionado[];
  perfilesADarDeBaja: readonly PerfilGestionado[];
  cursosIds: readonly string[];
}

/** Filtro del listado de administrativos; el rol solo puede ser uno de los dos que lo componen. */
export interface FiltroAdministrativos {
  busqueda?: string;
  rol?: 'Director' | 'Administrador';
}

/** Datos personales que muestra la ficha de una persona; la fecha de nacimiento va como AAAA-MM-DD. */
export interface DatosFichaPersona {
  personaId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  dni: string;
  fechaNacimiento: string;
  genero: string | null;
  telefono: string | null;
  direccion: string | null;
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
 * Datos personales que se pueden corregir en una persona sin perfil. Solo vienen los campos que se
 * cambian; `null` borra un dato opcional. El DNI y el correo de acceso no se editan por aquí.
 */
export interface CambiosDatosPersona {
  nombres?: string;
  dni?: string;
  /** Cambia el correo de acceso de la cuenta y el correo de contacto de la persona a la vez. */
  correoAcceso?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string | null;
  fechaNacimiento?: Date;
  genero?: string;
  telefono?: string | null;
  direccion?: string | null;
}

/** Si la persona tiene algún perfil de docente, estudiante o apoderado vigente (uno dado de baja no cuenta). */
export interface EstadoParaEdicion {
  tienePerfilVigente: boolean;
}

/** Datos de la persona que se crea en el alta. */
export interface DatosPersonaNueva {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  dni: string;
  fechaNacimiento: Date;
  genero: string;
  telefono?: string;
  direccion?: string;
  correo: string;
}

/**
 * @description Puerto de lectura y escritura de los roles de una cuenta. El adaptador arma el contexto
 * de las reglas (perfiles, conteos de otras cuentas activas, si quien actúa es la propia persona) y
 * aplica el cambio de forma atómica.
 */
export abstract class RepositorioRoles {
  /** Estado de la persona y su contexto de roles; null si la persona no existe o está eliminada. */
  abstract contextoDePersona(
    personaId: string,
    actorCuentaId: string,
  ): Promise<EstadoPersonaRoles | null>;

  /**
   * Cuentas con Director o Administrador (en cualquier estado) cuya persona no está eliminada, con todos
   * sus roles; el filtro de rol y la búsqueda (nombres, apellidos, DNI o correo de acceso) se aplican aquí.
   */
  abstract listarAdministrativos(filtro: FiltroAdministrativos): Promise<FilaAdministrativo[]>;

  /** Perfiles vigentes de la persona; null si la persona no existe o está eliminada. */
  abstract estadoParaEdicion(personaId: string): Promise<EstadoParaEdicion | null>;

  /** Escribe solo los datos indicados, actualiza la fecha de modificación y devuelve la ficha resultante. */
  abstract actualizarDatosPersona(
    personaId: string,
    cambios: CambiosDatosPersona,
  ): Promise<DatosFichaPersona>;

  /**
   * Asigna y retira roles de la cuenta y crea, reactiva o da de baja los perfiles de la persona, todo
   * en una sola operación atómica. Antes de escribir vuelve a comprobar los bloqueos de baja y, al
   * terminar, que quede algún administrador activo; si alguno falla lanza 422 y no queda nada escrito.
   * Un código de docente repetido por una carrera lanza 409.
   */
  abstract aplicarRoles(cuentaId: string, personaId: string, cambio: CambioDeRoles): Promise<void>;

  /**
   * Comprueba que los cursos existan (404) y que su área curricular esté vigente (400), sin escribir nada.
   * El alta de personas la usa antes de crear la persona; `aplicarRoles` la repite dentro de su
   * transacción para cubrir cambios entre ambas llamadas.
   */
  abstract validarCursos(cursosIds: readonly string[]): Promise<void>;

  /**
   * Indica si existe una persona no eliminada con ese DNI. Con `excluirPersonaId` no cuenta a esa persona,
   * para poder comprobar un cambio de DNI sin chocar con el valor que ya tiene.
   */
  abstract existePersonaConDni(dni: string, excluirPersonaId?: string): Promise<boolean>;

  /** Indica si el correo ya es de una cuenta (en cualquier estado) o de una persona no eliminada. */
  abstract correoDeAccesoEnUso(correo: string): Promise<boolean>;

  /**
   * Indica si el correo ya es el de acceso de la cuenta de otra persona o el correo de otra persona no eliminada;
   * el que ya tiene la propia persona no cuenta, para poder reenviarlo sin chocar consigo misma.
   */
  abstract correoEnUsoPorOtro(correo: string, personaId: string): Promise<boolean>;

  /** Crea la persona (sin cuenta de acceso) y devuelve su identificador. */
  abstract crearPersona(datos: DatosPersonaNueva): Promise<{ id: string }>;

  /**
   * Compensación del alta de personas: borra definitivamente la fila de una persona
   * creada segundos antes en la misma solicitud y que aún no tiene cuenta. No es un borrado lógico
   * porque esa persona nunca llegó a existir para el resto del sistema; no debe usarse con personas
   * que ya tengan cuenta o datos asociados.
   */
  abstract eliminarPersona(personaId: string): Promise<void>;
}
