/**
 * @description Etapa del flujo de continuidad para matrículas PENDIENTE en años POR_ABRIR.
 * Determina el siguiente paso que debe dar el apoderado o el administrador.
 */
export enum EtapaContinuidad {
  PENDIENTE_CONFIRMACION_FICHA = 'PENDIENTE_CONFIRMACION_FICHA',
  PENDIENTE_VALIDACION_FICHA = 'PENDIENTE_VALIDACION_FICHA',
  PENDIENTE_VALIDACION_DESCUENTO = 'PENDIENTE_VALIDACION_DESCUENTO',
  PENDIENTE_PAGO = 'PENDIENTE_PAGO',
}

/**
 * @description Datos necesarios para determinar la etapa de continuidad de una matrícula.
 */
export interface DatosEtapa {
  estado: string;
  fechaConformidad: Date | null;
  cantidadObligaciones: number;
  fechaRegistroMatricula: Date;
  fichaFechaModificacion: Date | null;
}

/**
 * Calcula la etapa de continuidad de una matrícula PENDIENTE en un año POR_ABRIR.
 * Devuelve null si la matrícula no está en estado PENDIENTE.
 *
 * Prioridad de etapas:
 *  1. Tiene obligaciones de pago → PENDIENTE_PAGO
 *  2. Tiene fecha_conformidad → PENDIENTE_VALIDACION_DESCUENTO
 *  3. La ficha fue modificada después del registro → PENDIENTE_VALIDACION_FICHA
 *  4. Sin cambios en la ficha → PENDIENTE_CONFIRMACION_FICHA
 */
export function calcularEtapaContinuidad(datos: DatosEtapa): EtapaContinuidad | null {
  if (datos.estado !== 'PENDIENTE') {
    return null;
  }
  const tieneObligaciones = datos.cantidadObligaciones > 0;

  if (tieneObligaciones) {
    return EtapaContinuidad.PENDIENTE_PAGO;
  }

  if (datos.fechaConformidad !== null) {
    return EtapaContinuidad.PENDIENTE_VALIDACION_DESCUENTO;
  }

  // Sin conformidad, sin obligaciones → revisar si la ficha fue modificada
  const fichaModificada =
    datos.fichaFechaModificacion !== null &&
    datos.fichaFechaModificacion !== undefined &&
    new Date(datos.fichaFechaModificacion).getTime() > new Date(datos.fechaRegistroMatricula).getTime();

  if (fichaModificada) {
    return EtapaContinuidad.PENDIENTE_VALIDACION_FICHA;
  }

  return EtapaContinuidad.PENDIENTE_CONFIRMACION_FICHA;
}
