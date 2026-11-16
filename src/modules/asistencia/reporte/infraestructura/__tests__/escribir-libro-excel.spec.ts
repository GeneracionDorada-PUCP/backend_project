import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { LibroDeReporte } from '../../aplicacion/armar-libro-reporte.js';
import { escribirLibroExcel } from '../escribir-libro-excel.js';

const LIBRO: LibroDeReporte = {
  nombreArchivo: 'reporte.xlsx',
  hojas: [
    {
      nombre: 'Resumen',
      filas: [
        ['Sección', '3ro A'],
        ['N.º', 'Estudiante'],
        [1, 'Huarote Aaron'],
      ],
      anchos: [14, 30],
      filaEncabezado: 1,
    },
    {
      nombre: '01 Huarote Aaron',
      filas: [
        ['Fecha', 'Observación'],
        ['07/05/2026', '=1+1 prueba'],
        ['08/05/2026', null],
      ],
      anchos: [14, 40],
      filaEncabezado: 0,
    },
  ],
};

async function abrir(libro: LibroDeReporte): Promise<Record<string, string>> {
  const contenido = await escribirLibroExcel(libro);
  const archivos = unzipSync(new Uint8Array(contenido));
  return Object.fromEntries(
    Object.entries(archivos).map(([nombre, bytes]) => [nombre, strFromU8(bytes)]),
  );
}

describe('escribirLibroExcel', () => {
  it('entrega un archivo ZIP, que es lo que es un .xlsx', async () => {
    const contenido = await escribirLibroExcel(LIBRO);

    expect(Buffer.isBuffer(contenido)).toBe(true);
    expect(contenido.subarray(0, 2).toString()).toBe('PK');
  });

  it('el libro tiene las hojas con sus nombres, en orden', async () => {
    const archivos = await abrir(LIBRO);

    const nombres = [...archivos['xl/workbook.xml'].matchAll(/<sheet [^>]*name="([^"]*)"/g)].map(
      (m) => m[1],
    );
    expect(nombres).toEqual(['Resumen', '01 Huarote Aaron']);
  });

  it('los textos y números de las celdas están en el archivo', async () => {
    const archivos = await abrir(LIBRO);

    expect(archivos['xl/sharedStrings.xml']).toContain('Huarote Aaron');
    expect(archivos['xl/worksheets/sheet1.xml']).toMatch(/<c r="A3"(?![^>]*t="s")[^>]*><v>1<\/v>/);
  });

  it('un texto que empieza con = queda como texto y no como fórmula', async () => {
    const archivos = await abrir(LIBRO);

    expect(archivos['xl/sharedStrings.xml']).toContain('=1+1 prueba');
    expect(archivos['xl/worksheets/sheet2.xml']).not.toContain('<f>');
  });

  it('aplica los anchos de columna', async () => {
    const archivos = await abrir(LIBRO);

    expect(archivos['xl/worksheets/sheet1.xml']).toContain('width="30"');
  });

  it('el encabezado va en negrita', async () => {
    const archivos = await abrir(LIBRO);

    expect(archivos['xl/styles.xml']).toContain('<b/>');
  });
});
