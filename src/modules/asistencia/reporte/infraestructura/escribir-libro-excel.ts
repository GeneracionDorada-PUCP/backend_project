import writeExcelFile from 'write-excel-file/node';
import type {
  CeldaDeLibro,
  HojaDeLibro,
  LibroDeReporte,
} from '../aplicacion/armar-libro-reporte.js';

type CeldaDeExcel = { value: string | number; fontWeight?: 'bold' } | null;

type HojaDeExcel = { sheet: string; data: CeldaDeExcel[][]; columns: { width: number }[] };

/**
 * El encabezado va en negrita. Una celda de texto se escribe siempre como texto, así que una observación
 * que empiece con `=`, `+`, `-` o `@` nunca se interpreta como fórmula.
 */
function aCelda(valor: CeldaDeLibro, negrita: boolean): CeldaDeExcel {
  if (valor === null) {
    return null;
  }
  return negrita ? { value: valor, fontWeight: 'bold' } : { value: valor };
}

function aHoja(hoja: HojaDeLibro): HojaDeExcel {
  return {
    sheet: hoja.nombre,
    data: hoja.filas.map((fila, i) =>
      fila.map((valor) => aCelda(valor, i === hoja.filaEncabezado)),
    ),
    columns: hoja.anchos.map((width) => ({ width })),
  };
}

/** Escribe el libro como un archivo `.xlsx` en memoria. */
export function escribirLibroExcel(libro: LibroDeReporte): Promise<Buffer> {
  return writeExcelFile(libro.hojas.map(aHoja)).toBuffer();
}
