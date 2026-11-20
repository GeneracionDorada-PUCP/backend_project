import { estado_cuenta } from '@prisma/client';

/**
 * Estado con el que se muestra a una persona en las listas de usuarios. Lo decide el servidor para que las
 * pantallas solo lo pinten; los rótulos siguen el nombre del valor.
 */
export const EstadoPersona = {
  ACTIVO: 'ACTIVO',
  INACTIVO: 'INACTIVO',
  PENDIENTE: 'PENDIENTE',
  BLOQUEADO: 'BLOQUEADO',
} as const;

export type EstadoPersona = (typeof EstadoPersona)[keyof typeof EstadoPersona];

const ESTADO_POR_CUENTA: Record<estado_cuenta, EstadoPersona> = {
  [estado_cuenta.ACTIVA]: EstadoPersona.ACTIVO,
  [estado_cuenta.PENDIENTE]: EstadoPersona.PENDIENTE,
  [estado_cuenta.BLOQUEADA]: EstadoPersona.BLOQUEADO,
};

/** Estado según la cuenta de acceso; sin cuenta (o sin el dato) no hay estado y no se inventa uno. */
export function estadoDeCuenta(cuenta: estado_cuenta | null | undefined): EstadoPersona | null {
  return cuenta ? ESTADO_POR_CUENTA[cuenta] : null;
}

/**
 * Estado de un docente: reúne el de su perfil (activo o inactivo) y el de su cuenta. Prima una cuenta
 * bloqueada; después, el perfil inactivo; después, una cuenta pendiente de su primer acceso.
 */
export function estadoDeDocente(
  activo: boolean,
  cuenta: estado_cuenta | null | undefined,
): EstadoPersona {
  const deCuenta = estadoDeCuenta(cuenta);
  if (deCuenta === EstadoPersona.BLOQUEADO) {
    return deCuenta;
  }
  if (!activo) {
    return EstadoPersona.INACTIVO;
  }
  return deCuenta ?? EstadoPersona.ACTIVO;
}

/**
 * Estado de un estudiante, que no tiene cuenta: activo si tiene una matrícula vigente (pendiente o
 * confirmada) en el año escolar activo. `null` significa que no hay año activo y no hay estado que mostrar.
 */
export function estadoDeEstudiante(tieneMatriculaVigente: boolean | null): EstadoPersona | null {
  if (tieneMatriculaVigente === null) {
    return null;
  }
  return tieneMatriculaVigente ? EstadoPersona.ACTIVO : EstadoPersona.INACTIVO;
}
