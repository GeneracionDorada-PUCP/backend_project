import { estado_cuenta } from '@prisma/client';
import { CodigoAdvertencia, ESTADOS_CUENTA_ACTIVOS } from '../tipos/roles.types.js';
import {
  MotivoBloqueo,
  type AccionBloqueo,
  type ResultadoBloqueo,
  type SituacionCuenta,
} from '../tipos/bloqueo.types.js';

/** Acción que corresponde a la cuenta según su estado; `null` si no tiene cuenta o está inactiva. */
export function accionDisponible(situacion: SituacionCuenta): AccionBloqueo | null {
  if (situacion.estado === estado_cuenta.BLOQUEADA) {
    return 'DESBLOQUEAR';
  }
  return situacion.estado !== null && ESTADOS_CUENTA_ACTIVOS.includes(situacion.estado)
    ? 'BLOQUEAR'
    : null;
}

/** Motivo por el que la acción no corresponde al estado de la cuenta, o `null` si corresponde. */
function motivoPorEstado(situacion: SituacionCuenta, accion: AccionBloqueo): MotivoBloqueo | null {
  if (situacion.cuentaId === null || situacion.estado === null) {
    return MotivoBloqueo.SIN_CUENTA;
  }
  const bloqueada = situacion.estado === estado_cuenta.BLOQUEADA;
  if (accion === 'BLOQUEAR' && bloqueada) {
    return MotivoBloqueo.YA_BLOQUEADA;
  }
  return accion === 'DESBLOQUEAR' && !bloqueada ? MotivoBloqueo.NO_BLOQUEADA : null;
}

/**
 * Decide si se puede bloquear o desbloquear la cuenta. Bloquear rechaza la propia cuenta y al único
 * administrador activo; bloquear al único Director se permite pero lo avisa. Desbloquear no tiene más
 * condición que estar bloqueada.
 */
export function evaluarBloqueo(
  situacion: SituacionCuenta,
  accion: AccionBloqueo,
): ResultadoBloqueo {
  const motivo = motivoPorEstado(situacion, accion);
  if (motivo) {
    return { permitido: false, motivo };
  }
  if (accion === 'DESBLOQUEAR') {
    return { permitido: true, advertencias: [] };
  }
  if (situacion.esLaPropiaCuenta) {
    return { permitido: false, motivo: MotivoBloqueo.CUENTA_PROPIA };
  }
  if (situacion.esAdministrador && situacion.administradoresActivosOtros === 0) {
    return { permitido: false, motivo: MotivoBloqueo.ULTIMO_ADMINISTRADOR };
  }
  const sinDirector = situacion.esDirector && situacion.directoresActivosOtros === 0;
  return { permitido: true, advertencias: sinDirector ? [CodigoAdvertencia.SIN_DIRECTOR] : [] };
}

/**
 * Estado al que vuelve una cuenta desbloqueada. Es `PENDIENTE` solo si nunca cambió su contraseña **ni**
 * inició sesión: las cuentas antiguas no tienen la fecha del cambio pero sí accesos, y no deben volver a
 * pedir una contraseña nueva.
 */
export function estadoAlDesbloquear(
  situacion: Pick<SituacionCuenta, 'contrasenaCambiadaEn' | 'ultimoAcceso'>,
): estado_cuenta {
  return situacion.contrasenaCambiadaEn === null && situacion.ultimoAcceso === null
    ? estado_cuenta.PENDIENTE
    : estado_cuenta.ACTIVA;
}
