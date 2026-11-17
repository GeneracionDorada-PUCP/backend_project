import { Rol, type RolTipo } from '../../../../../common/constants/roles.constants.js';
import {
  CodigoAdvertencia,
  MotivoRechazo,
  ROLES_GESTIONABLES,
  type ContextoRoles,
  type OpcionRol,
  type PerfilGestionado,
  type Rechazo,
  type ResultadoCambio,
} from '../tipos/roles.types.js';

/** Rol que lleva un perfil propio, el perfil que crea o da de baja y si la cuenta lo tiene vigente. */
const ROLES_CON_PERFIL: readonly {
  rol: RolTipo;
  perfil: PerfilGestionado;
  vigente: (ctx: ContextoRoles) => boolean;
}[] = [
  { rol: Rol.DOCENTE, perfil: 'Docente', vigente: (ctx) => ctx.tienePerfilDocente },
  { rol: Rol.APODERADO, perfil: 'Apoderado', vigente: (ctx) => ctx.tienePerfilApoderado },
];

/** Motivo de un bloqueo y, cuando depende de un conteo, la cantidad que lo causa. */
type Bloqueo = Pick<Rechazo, 'motivo' | 'cantidad'>;

/** Indica si el rol se puede asignar o quitar desde la gestión de roles. */
function esGestionable(rol: RolTipo): boolean {
  return (ROLES_GESTIONABLES as readonly RolTipo[]).includes(rol);
}

/** Motivo por el que no se puede asignar un rol gestionable que la cuenta no tiene, o null si se puede. */
function motivoAlAgregar(rol: RolTipo, ctx: ContextoRoles): MotivoRechazo | null {
  // El rol cuenta aunque el perfil ya no esté vigente: un estudiante dado de baja conserva el rol.
  if (ctx.tienePerfilEstudiante || ctx.rolesActuales.includes(Rol.ESTUDIANTE)) {
    return MotivoRechazo.ESTUDIANTE_EXCLUSIVO;
  }
  return null;
}

/**
 * Bloqueo por el que no se puede quitar un rol gestionable que la cuenta tiene, o null si se puede.
 * Las reglas de Docente y Apoderado aplican solo con el perfil vigente: un rol suelto siempre se quita.
 */
function bloqueoAlQuitar(rol: RolTipo, ctx: ContextoRoles): Bloqueo | null {
  if (rol === Rol.ADMINISTRADOR && ctx.actorEsLaPersona) {
    return { motivo: MotivoRechazo.AUTOQUITAR_ADMINISTRADOR };
  }
  if (rol === Rol.ADMINISTRADOR && ctx.administradoresActivosOtros === 0) {
    return { motivo: MotivoRechazo.ULTIMO_ADMINISTRADOR };
  }
  if (rol === Rol.DOCENTE && ctx.tienePerfilDocente && ctx.esTutorVigente) {
    return { motivo: MotivoRechazo.DOCENTE_ES_TUTOR };
  }
  if (rol === Rol.DOCENTE && ctx.tienePerfilDocente && ctx.clasesAsignadasVigentes > 0) {
    return {
      motivo: MotivoRechazo.DOCENTE_CON_CLASES_ASIGNADAS,
      cantidad: ctx.clasesAsignadasVigentes,
    };
  }
  if (
    rol === Rol.APODERADO &&
    ctx.tienePerfilApoderado &&
    ctx.estudiantesSoloConEsteApoderado > 0
  ) {
    return {
      motivo: MotivoRechazo.APODERADO_UNICO_DE_ESTUDIANTES,
      cantidad: ctx.estudiantesSoloConEsteApoderado,
    };
  }
  return null;
}

/** Rechazos por los roles solicitados que la cuenta aún no tiene, en el orden del pedido. */
function rechazosAlAgregar(solicitados: readonly RolTipo[], ctx: ContextoRoles): Rechazo[] {
  const rechazos: Rechazo[] = [];
  for (const rol of solicitados) {
    if (ctx.rolesActuales.includes(rol)) {
      continue;
    }
    const motivo = motivoDeRolSolicitado(rol, ctx);
    if (motivo) {
      rechazos.push({ rol, motivo });
    }
  }
  return rechazos;
}

/** Motivo de rechazo de un rol solicitado que la cuenta no tiene: Tutor y Estudiante nunca se asignan aquí. */
function motivoDeRolSolicitado(rol: RolTipo, ctx: ContextoRoles): MotivoRechazo | null {
  if (rol === Rol.TUTOR) {
    return MotivoRechazo.TUTOR_GESTIONADO_POR_TUTORIA;
  }
  if (rol === Rol.ESTUDIANTE) {
    return MotivoRechazo.ESTUDIANTE_EXCLUSIVO;
  }
  return motivoAlAgregar(rol, ctx);
}

/** Rechazos por los roles gestionables que la cuenta tiene y el pedido no incluye. */
function rechazosAlQuitar(solicitados: readonly RolTipo[], ctx: ContextoRoles): Rechazo[] {
  const rechazos: Rechazo[] = [];
  for (const rol of ctx.rolesActuales) {
    if (!esGestionable(rol) || solicitados.includes(rol)) {
      continue;
    }
    const bloqueo = bloqueoAlQuitar(rol, ctx);
    if (bloqueo) {
      rechazos.push({ rol, ...bloqueo });
    }
  }
  return rechazos;
}

/**
 * @description Advertencias sobre el cargo de Director según cuántos directores activos quedarán.
 * @param directoresActivosOtros Directores activos sin contar la cuenta evaluada.
 * @param tendraDirector Indica si la cuenta evaluada tendrá el rol Director tras el cambio.
 * @returns SIN_DIRECTOR si no quedará ninguno, VARIOS_DIRECTORES si quedará más de uno, o vacío.
 */
export function advertenciasDeDirector(
  directoresActivosOtros: number,
  tendraDirector: boolean,
): CodigoAdvertencia[] {
  const total = directoresActivosOtros + (tendraDirector ? 1 : 0);
  if (total === 0) {
    return [CodigoAdvertencia.SIN_DIRECTOR];
  }
  if (total > 1) {
    return [CodigoAdvertencia.VARIOS_DIRECTORES];
  }
  return [];
}

/** Perfiles que hay que crear o reactivar: rol solicitado cuya cuenta no tiene el perfil vigente. */
function perfilesPorActivar(pedidos: readonly RolTipo[], ctx: ContextoRoles): PerfilGestionado[] {
  return ROLES_CON_PERFIL.filter((p) => pedidos.includes(p.rol) && !p.vigente(ctx)).map(
    (p) => p.perfil,
  );
}

/** Perfiles que hay que dar de baja: rol que la cuenta tiene, no se solicita y conserva el perfil vigente. */
function perfilesPorDarDeBaja(pedidos: readonly RolTipo[], ctx: ContextoRoles): PerfilGestionado[] {
  return ROLES_CON_PERFIL.filter(
    (p) => ctx.rolesActuales.includes(p.rol) && !pedidos.includes(p.rol) && p.vigente(ctx),
  ).map((p) => p.perfil);
}

/**
 * @description Evalúa el conjunto de roles solicitado para una cuenta y junta todos los rechazos.
 * Tutor y Estudiante no son gestionables: si la cuenta ya los tiene se conservan y se ignoran en el
 * pedido; si no los tiene, pedirlos es un rechazo. Los roles finales son los gestionables solicitados
 * más Tutor y Estudiante cuando la cuenta ya los tenía. Docente y Apoderado no exigen perfil previo:
 * si la cuenta no lo tiene vigente se pide activarlo (crearlo o reactivarlo) y, al quitar el rol con el
 * perfil vigente, se pide darlo de baja, salvo que una regla lo impida.
 * @param solicitados Roles que debe tener la cuenta tras el cambio.
 * @param ctx Situación actual de la cuenta y conteos de otras cuentas activas.
 * @returns Roles finales, rechazos de las reglas incumplidas, advertencias sobre el Director y los
 * perfiles por activar o dar de baja. Contrato para quien consume el resultado: hay que mirar
 * `rechazos` primero; si trae alguno, se rechaza el cambio completo y no se aplica nada, aunque
 * `roles`, `perfilesAActivar` y `perfilesADarDeBaja` vengan informados.
 */
export function validarCambioDeRoles(
  solicitados: readonly RolTipo[],
  ctx: ContextoRoles,
): ResultadoCambio {
  const pedidos = [...new Set(solicitados)];
  const conservados = [Rol.TUTOR, Rol.ESTUDIANTE].filter((rol) => ctx.rolesActuales.includes(rol));
  const roles = [...pedidos.filter(esGestionable), ...conservados];
  const rechazos = [...rechazosAlAgregar(pedidos, ctx), ...rechazosAlQuitar(pedidos, ctx)];
  if (roles.length === 0) {
    rechazos.push({ rol: null, motivo: MotivoRechazo.SIN_ROLES });
  }
  const advertencias = advertenciasDeDirector(
    ctx.directoresActivosOtros,
    roles.includes(Rol.DIRECTOR),
  );
  return {
    roles,
    rechazos,
    advertencias,
    perfilesAActivar: perfilesPorActivar(pedidos, ctx),
    perfilesADarDeBaja: perfilesPorDarDeBaja(pedidos, ctx),
  };
}

/** Bloqueo que impide cambiar un rol gestionable en la ventana de gestión, o null si se puede cambiar. */
function bloqueoDeOpcion(rol: RolTipo, marcado: boolean, ctx: ContextoRoles): Bloqueo | null {
  if (marcado) {
    return bloqueoAlQuitar(rol, ctx);
  }
  const motivo = motivoAlAgregar(rol, ctx);
  return motivo ? { motivo } : null;
}

/**
 * @description Calcula el estado de cada rol gestionable para la ventana de gestión: si está marcado,
 * si la cuenta tiene su perfil vigente, si el usuario puede cambiarlo y, de no poder, el motivo y la
 * cantidad que lo bloquea. Tutor y Estudiante no se muestran.
 * @param ctx Situación actual de la cuenta y conteos de otras cuentas activas.
 * @returns Una opción por rol, en el orden Director, Administrador, Docente, Apoderado.
 */
export function calcularOpciones(ctx: ContextoRoles): OpcionRol[] {
  return ROLES_GESTIONABLES.map((rol) => {
    const marcado = ctx.rolesActuales.includes(rol);
    const bloqueo = bloqueoDeOpcion(rol, marcado, ctx);
    const tienePerfil = ROLES_CON_PERFIL.some((p) => p.rol === rol && p.vigente(ctx));
    return {
      rol,
      marcado,
      tienePerfil,
      editable: bloqueo === null,
      motivo: bloqueo?.motivo ?? null,
      cantidad: bloqueo?.cantidad ?? null,
    };
  });
}
