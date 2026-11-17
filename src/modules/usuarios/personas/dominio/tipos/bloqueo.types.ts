import type { estado_cuenta } from '@prisma/client';
import type { CodigoAdvertencia } from './roles.types.js';

/** Motivos por los que no se puede bloquear o desbloquear una cuenta. */
export enum MotivoBloqueo {
  CUENTA_PROPIA = 'CUENTA_PROPIA',
  ULTIMO_ADMINISTRADOR = 'ULTIMO_ADMINISTRADOR',
  SIN_CUENTA = 'SIN_CUENTA',
  YA_BLOQUEADA = 'YA_BLOQUEADA',
  NO_BLOQUEADA = 'NO_BLOQUEADA',
}

/** Qué se le hace a la cuenta: bloquearla o devolverle el acceso. */
export type AccionBloqueo = 'BLOQUEAR' | 'DESBLOQUEAR';

/** Código del 422 que rechaza un bloqueo; el filtro global lo deja pasar junto con `detalle`. */
export const CODIGO_BLOQUEO_RECHAZADO = 'BLOQUEO_RECHAZADO';

/**
 * Situación de una persona frente al bloqueo. Los conteos «otros» excluyen a la cuenta evaluada y solo
 * cuentan cuentas activas o pendientes: una cuenta bloqueada no cuenta como activa.
 */
export interface SituacionCuenta {
  personaId: string;
  nombre: string;
  cuentaId: string | null;
  estado: estado_cuenta | null;
  contrasenaCambiadaEn: Date | null;
  ultimoAcceso: Date | null;
  /** La cuenta evaluada es la de quien actúa. */
  esLaPropiaCuenta: boolean;
  esAdministrador: boolean;
  esDirector: boolean;
  administradoresActivosOtros: number;
  directoresActivosOtros: number;
}

/** Resultado de evaluar una acción: se permite (con avisos que no la impiden) o se rechaza con su motivo. */
export type ResultadoBloqueo =
  | { permitido: true; advertencias: CodigoAdvertencia[] }
  | { permitido: false; motivo: MotivoBloqueo };
