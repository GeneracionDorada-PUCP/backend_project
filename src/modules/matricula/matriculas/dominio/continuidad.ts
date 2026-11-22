import { tipo_resultado_promocion } from '@prisma/client';

/**
 * @description Cómo continúa un estudiante al año siguiente según el resultado de promoción que
 * registró el módulo Académico (AC-H27) en su matrícula de origen.
 */
export interface DestinoContinuidad {
  /** Se matricula en el mismo grado del año de origen. */
  repite: boolean;
  /** Motivo por el que aún no puede continuar; null si puede hacerlo. */
  bloqueo: string | null;
}

/**
 * Traduce el resultado de promoción del año de origen a la regla de continuidad (AD-H01):
 *
 * - PROMOVIDO: pasa al grado siguiente.
 * - PERMANECE (y el valor histórico NO_PROMOVIDO): se matricula en el mismo grado.
 * - REQUIERE_RECUPERACION: queda bloqueado hasta conocer el resultado de la recuperación.
 * - PENDIENTE_VALIDACION: queda bloqueado hasta que la Dirección valide el resultado.
 * - Sin resultado: el administrador decide la promoción al aprobar la ficha (criterio de AD-H01).
 *
 * @param resultado resultado de promoción de la matrícula de origen, o null si no existe
 * @returns si repite el grado y el bloqueo académico, si lo hay
 */
export function evaluarResultadoPromocion(
  resultado: tipo_resultado_promocion | null | undefined,
): DestinoContinuidad {
  switch (resultado) {
    case tipo_resultado_promocion.PERMANECE:
    case tipo_resultado_promocion.NO_PROMOVIDO:
      return { repite: true, bloqueo: null };
    case tipo_resultado_promocion.REQUIERE_RECUPERACION:
      return {
        repite: false,
        bloqueo:
          'Situación académica: requiere recuperación pedagógica; la continuidad se habilita ' +
          'cuando se registre el resultado final',
      };
    case tipo_resultado_promocion.PENDIENTE_VALIDACION:
      return {
        repite: false,
        bloqueo:
          'Situación académica: el resultado de promoción está pendiente de validación por ' +
          'la Dirección',
      };
    default:
      return { repite: false, bloqueo: null };
  }
}
