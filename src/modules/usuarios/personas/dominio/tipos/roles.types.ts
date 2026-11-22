import { estado_cuenta } from '@prisma/client';
import { Rol, type RolTipo } from '../../../../../common/constants/roles.constants.js';

/** Estados de cuenta que cuentan como activos para las reglas y los conteos; una cuenta BLOQUEADA no cuenta. */
export const ESTADOS_CUENTA_ACTIVOS: readonly estado_cuenta[] = [
  estado_cuenta.ACTIVA,
  estado_cuenta.PENDIENTE,
];

/** Motivos por los que un cambio de roles se rechaza o una opción de rol no se puede editar. */
export enum MotivoRechazo {
  ESTUDIANTE_EXCLUSIVO = 'ESTUDIANTE_EXCLUSIVO',
  TUTOR_GESTIONADO_POR_TUTORIA = 'TUTOR_GESTIONADO_POR_TUTORIA',
  /** El docente tiene una tutoría vigente: es tutor de una sección de un año no cerrado. */
  DOCENTE_ES_TUTOR = 'DOCENTE_ES_TUTOR',
  /** El apoderado es el único apoderado de uno o más estudiantes. */
  APODERADO_UNICO_DE_ESTUDIANTES = 'APODERADO_UNICO_DE_ESTUDIANTES',
  /** El docente tiene clases asignadas en horarios de años no cerrados. */
  DOCENTE_CON_CLASES_ASIGNADAS = 'DOCENTE_CON_CLASES_ASIGNADAS',
  AUTOQUITAR_ADMINISTRADOR = 'AUTOQUITAR_ADMINISTRADOR',
  ULTIMO_ADMINISTRADOR = 'ULTIMO_ADMINISTRADOR',
  SIN_ROLES = 'SIN_ROLES',
}

/** Mensaje del 404 cuando la persona no existe o está eliminada. */
export const MENSAJE_PERSONA_NO_EXISTE = 'La persona no existe';

/** Mensaje del 409 cuando la persona todavía no tiene cuenta de acceso. */
export const MENSAJE_SIN_CUENTA =
  'La persona todavía no tiene cuenta de acceso. Genere sus credenciales primero.';

/** Mensaje del 404 de la gestión de roles y del bloqueo cuando la persona no existe o está eliminada. */
export const MENSAJE_PERSONA_INEXISTENTE = 'No se encontró a la persona';

/** Mensaje del 422 que rechaza un cambio de roles; la lista de `Rechazo` viaja en `detalle`. */
export const MENSAJE_CAMBIO_ROLES_RECHAZADO = 'No se puede guardar el cambio de roles';

/** Código del 422 que rechaza un cambio de roles; el filtro global lo deja pasar junto con `detalle`. */
export const CODIGO_CAMBIO_ROLES_RECHAZADO = 'CAMBIO_ROLES_RECHAZADO';

/** Avisos que no impiden guardar el cambio, pero que se muestran antes de confirmarlo. */
export enum CodigoAdvertencia {
  SIN_DIRECTOR = 'SIN_DIRECTOR',
  VARIOS_DIRECTORES = 'VARIOS_DIRECTORES',
}

/** Roles que se pueden asignar o quitar desde la gestión de roles; Tutor y Estudiante se gestionan por otras vías. */
export const ROLES_GESTIONABLES = [
  Rol.DIRECTOR,
  Rol.ADMINISTRADOR,
  Rol.DOCENTE,
  Rol.APODERADO,
] as const;

/** Perfiles que la gestión de roles crea, reactiva o da de baja junto con el rol. */
export type PerfilGestionado = 'Docente' | 'Apoderado';

/**
 * Situación de una cuenta que las reglas necesitan; los conteos «otros» excluyen a la cuenta evaluada.
 * Los perfiles de Docente y Apoderado cuentan solo si están vigentes (no dados de baja).
 */
export interface ContextoRoles {
  actorEsLaPersona: boolean;
  rolesActuales: readonly RolTipo[];
  tienePerfilDocente: boolean;
  tienePerfilApoderado: boolean;
  tienePerfilEstudiante: boolean;
  /** Es tutor de una sección de un año no cerrado. */
  esTutorVigente: boolean;
  /** Estudiantes cuyo único apoderado es esta persona. */
  estudiantesSoloConEsteApoderado: number;
  /** Clases del docente en horarios de años no cerrados. */
  clasesAsignadasVigentes: number;
  administradoresActivosOtros: number;
  directoresActivosOtros: number;
}

/** Rechazo de una regla; `rol` es null si no corresponde a un rol y `cantidad` cuenta lo que bloquea. */
export interface Rechazo {
  rol: RolTipo | null;
  motivo: MotivoRechazo;
  cantidad?: number;
}

/**
 * Resultado de evaluar un cambio de roles: roles finales, rechazos encontrados, advertencias y los
 * perfiles por activar (crear o reactivar, lo decide el adaptador) o dar de baja.
 */
export interface ResultadoCambio {
  roles: RolTipo[];
  rechazos: Rechazo[];
  advertencias: CodigoAdvertencia[];
  perfilesAActivar: readonly PerfilGestionado[];
  perfilesADarDeBaja: readonly PerfilGestionado[];
}

/**
 * Estado de un rol en la ventana de gestión: si está marcado, si la cuenta tiene su perfil vigente, si se
 * puede cambiar y por qué no; `cantidad` es lo que bloquea cuando el motivo es un conteo.
 */
export interface OpcionRol {
  rol: RolTipo;
  marcado: boolean;
  tienePerfil: boolean;
  editable: boolean;
  motivo: MotivoRechazo | null;
  cantidad: number | null;
}
