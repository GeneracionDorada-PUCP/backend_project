import writeExcelFile from 'write-excel-file/node';
import type { ReportePagosEntity } from '../dominio/reporte-pagos.entity.js';
import { NOMBRE_ESTADO_REPORTE, NOMBRE_TIPO_PAGO } from '../reporte-pagos.constants.js';

type ValorCelda = string | number | null;
type CeldaExcel = { value: string | number; fontWeight?: 'bold' } | null;
type HojaExcel = { sheet: string; data: CeldaExcel[][]; columns: { width: number }[] };

/**
 * @description Fila de obligación que se exporta en la hoja de detalle
 */
export interface LineaExportable {
  codigoEstudiante: string;
  estudiante: string;
  dni: string;
  grado: string;
  seccion: string;
  concepto: string;
  tipoPago: keyof typeof NOMBRE_TIPO_PAGO;
  fechaLimitePago: Date;
  montoBase: number;
  descuento: number;
  mora: number;
  montoTotal: number;
  estado: string;
  fechaPago: Date | null;
  codigoOperacion: string | null;
}

const fecha = (valor: Date | null): string => (valor ? valor.toISOString().slice(0, 10) : '');

/**
 * Una celda de texto siempre se escribe como texto: un nombre que empiece con `=` no se
 * interpreta como fórmula.
 */
function aCelda(valor: ValorCelda, negrita = false): CeldaExcel {
  if (valor === null || valor === '') {
    return null;
  }
  return negrita ? { value: valor, fontWeight: 'bold' } : { value: valor };
}

function hoja(nombre: string, filas: ValorCelda[][], anchos: number[], encabezado = 0): HojaExcel {
  return {
    sheet: nombre,
    data: filas.map((fila, i) => fila.map((valor) => aCelda(valor, i === encabezado))),
    columns: anchos.map((width) => ({ width })),
  };
}

function hojaResumen(reporte: ReportePagosEntity): HojaExcel {
  const r = reporte.resumen;
  const filas: ValorCelda[][] = [
    ['Reporte de pagos', `Año escolar ${reporte.anio}`],
    ['Fecha de corte', fecha(reporte.fechaCorte)],
    [null],
    ['Concepto', 'Cantidad', 'Monto (S/)'],
    ['Emitido', r.cantidad - r.cantidadNoParticipantes, r.montoEmitido],
    ['Recaudado', r.cantidadPagadas, r.montoRecaudado],
    ['Pendiente (en plazo)', r.cantidadPendientes, r.montoPendiente],
    ['Vencido (incluye mora)', r.cantidadVencidas, r.montoVencido],
    ['Mora', null, r.moraTotal],
    ['No participa (actividades vencidas)', r.cantidadNoParticipantes, null],
    [null],
    ['Tipo de cobro', 'Recaudado (S/)', 'Pendiente (S/)', 'Vencido (S/)', 'Mora (S/)'],
    ...reporte.porTipo.map((t) => [
      NOMBRE_TIPO_PAGO[t.tipoPago],
      t.montoRecaudado,
      t.montoPendiente,
      t.montoVencido,
      t.moraTotal,
    ]),
  ];
  return {
    sheet: 'Resumen',
    data: filas.map((fila, i) => fila.map((valor) => aCelda(valor, [0, 3, 11].includes(i)))),
    columns: [36, 18, 18, 18, 14].map((width) => ({ width })),
  };
}

function hojaEstudiantes(reporte: ReportePagosEntity): HojaExcel {
  const situacion: Record<string, string> = {
    AL_DIA: 'Al día',
    POR_PAGAR: 'Por pagar',
    CON_DEUDA_VENCIDA: 'Deuda vencida',
  };
  return hoja(
    'Estudiantes',
    [
      [
        'Código',
        'Estudiante',
        'Grado',
        'Sección',
        'Recaudado (S/)',
        'Pendiente (S/)',
        'Vencido (S/)',
        'Mora (S/)',
        'Cuotas vencidas',
        'Situación',
      ],
      ...reporte.estudiantes.map((e) => [
        e.codigoEstudiante,
        e.estudiante,
        e.grado,
        e.seccion,
        e.montoRecaudado,
        e.montoPendiente,
        e.montoVencido,
        e.moraTotal,
        e.cantidadVencidas,
        situacion[e.situacion],
      ]),
    ],
    [20, 36, 20, 10, 16, 16, 16, 12, 16, 16],
  );
}

function hojaObligaciones(lineas: LineaExportable[]): HojaExcel {
  return hoja(
    'Obligaciones',
    [
      [
        'Código',
        'Estudiante',
        'DNI',
        'Grado',
        'Sección',
        'Concepto',
        'Tipo',
        'Vencimiento',
        'Monto base (S/)',
        'Descuento (S/)',
        'Mora (S/)',
        'Total (S/)',
        'Estado',
        'Fecha de pago',
        'Operación',
      ],
      ...lineas.map((l) => [
        l.codigoEstudiante,
        l.estudiante,
        l.dni,
        l.grado,
        l.seccion,
        l.concepto,
        NOMBRE_TIPO_PAGO[l.tipoPago],
        fecha(l.fechaLimitePago),
        l.montoBase,
        l.descuento,
        l.mora,
        l.montoTotal,
        NOMBRE_ESTADO_REPORTE[l.estado] ?? l.estado,
        fecha(l.fechaPago),
        l.codigoOperacion,
      ]),
    ],
    [20, 36, 12, 20, 10, 32, 12, 14, 16, 14, 12, 14, 14, 14, 24],
  );
}

/**
 * Escribe el reporte de pagos (AD-H12) como un libro `.xlsx` en memoria con tres hojas:
 * resumen, estudiantes y obligaciones
 *
 * @param reporte reporte calculado con los filtros elegidos
 * @param lineas obligaciones del reporte, una por fila
 */
export function escribirReportePagosExcel(
  reporte: ReportePagosEntity,
  lineas: LineaExportable[],
): Promise<Buffer> {
  return writeExcelFile([
    hojaResumen(reporte),
    hojaEstudiantes(reporte),
    hojaObligaciones(lineas),
  ]).toBuffer();
}
