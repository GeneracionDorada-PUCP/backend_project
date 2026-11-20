import { estado_matricula, tipo_pago } from '@prisma/client';

/** Matrículas cuyas obligaciones no se reportan: las anuladas no generan cobro. */
export const ESTADOS_ANULADOS_REPORTE: estado_matricula[] = [estado_matricula.ANULADA];

/** Tipo MIME del libro de Excel exportado. */
export const TIPO_MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Nombre del tipo de cobro en el reporte exportado. */
export const NOMBRE_TIPO_PAGO: Record<tipo_pago, string> = {
  [tipo_pago.MATRICULA]: 'Matrícula',
  [tipo_pago.PENSION]: 'Pensión',
  [tipo_pago.COBRO_ADICIONAL]: 'Actividad',
};

/** Nombre del estado de la obligación en el reporte exportado. */
export const NOMBRE_ESTADO_REPORTE: Record<string, string> = {
  PAGADO: 'Pagado',
  PENDIENTE: 'Pendiente',
  VENCIDO: 'Vencido',
  NO_PARTICIPANTE: 'No participa',
};
