import { describe, expect, it } from 'vitest';
import type { AlumnoConfirmado } from '../../../compartido/dominio/tipos/asistencia-comun.types.js';
import {
  ID_PERIODO_ANIO,
  type DetalleDiarioAlumno,
  type ReporteDeAsistencia,
  type ResumenAlumno,
} from '../../dominio/tipos/reporte.types.js';
import { armarLibroReporte } from '../armar-libro-reporte.js';

function alumno(matriculaId: string, apellidoPaterno: string, nombres: string): AlumnoConfirmado {
  return {
    matriculaId,
    nombres,
    apellidoPaterno,
    apellidoMaterno: null,
    dni: `dni-${matriculaId}`,
  };
}

function resumen(base: AlumnoConfirmado, parcial: Partial<ResumenAlumno> = {}): ResumenAlumno {
  return {
    ...base,
    presentes: 3,
    tardanzas: 1,
    inasistencias: 1,
    diasConRegistro: 5,
    porcentajeAsistencia: 80,
    incidencias: 2,
    justificadas: 1,
    inasistenciasJustificadas: 1,
    tardanzasJustificadas: 0,
    ...parcial,
  };
}

function reporte(
  alumnos: ResumenAlumno[],
  periodo: Partial<ReporteDeAsistencia['periodo'] & object> = {},
): ReporteDeAsistencia {
  return {
    seccion: {
      id: 's1',
      nombre: 'A',
      grado: '3ro de Secundaria',
      anioInicio: '2026-03-01',
      anioFin: '2026-12-20',
      tutorActivo: true,
    },
    periodos: [],
    periodo: {
      id: 'p4',
      orden: 4,
      inicio: '2026-09-01',
      fin: '2026-12-18',
      seleccionable: true,
      ...periodo,
    },
    fechaCorte: '2026-10-29',
    resumen: {
      totalInasistencias: 0,
      inasistenciasSinJustificar: 0,
      totalTardanzas: 0,
      tardanzasSinJustificar: 0,
      incidencias: 0,
      justificadas: 0,
      porcentajeJustificadas: null,
    },
    alumnos,
  };
}

function detalleDe(
  a: AlumnoConfirmado,
  filas: DetalleDiarioAlumno['filas'] = [],
): DetalleDiarioAlumno {
  return { alumno: a, filas };
}

const HUAROTE = alumno('m1', 'Huarote', 'Aaron');
const UNDA = alumno('m2', 'Unda', 'Leo');

describe('armarLibroReporte', () => {
  it('la primera hoja es «Resumen» y sigue una hoja por alumno en el orden recibido', () => {
    const libro = armarLibroReporte(reporte([resumen(HUAROTE), resumen(UNDA)]), [
      detalleDe(HUAROTE),
      detalleDe(UNDA),
    ]);

    expect(libro.hojas.map((h) => h.nombre)).toEqual([
      'Resumen',
      '01 Huarote Aaron',
      '02 Unda Leo',
    ]);
  });

  it('la hoja de resumen lleva sección, periodo, fecha de corte y una fila por alumno', () => {
    const libro = armarLibroReporte(
      reporte([
        resumen(HUAROTE, { porcentajeAsistencia: 88.9, incidencias: 3, justificadas: 1 }),
        resumen(UNDA, {
          porcentajeAsistencia: null,
          incidencias: 0,
          justificadas: 0,
          diasConRegistro: 0,
        }),
      ]),
      [detalleDe(HUAROTE), detalleDe(UNDA)],
    );

    const filas = libro.hojas[0].filas;
    expect(filas[0]).toEqual(['Sección', '3ro de Secundaria A']);
    expect(filas[1]).toEqual(['Periodo', 'Bimestre IV - 2026']);
    expect(filas[2]).toEqual(['Datos al', '29/10/2026']);
    const encabezado = libro.hojas[0].filaEncabezado;
    expect(filas[encabezado]).toEqual([
      'N.º',
      'Estudiante',
      'DNI',
      'Presentes',
      'Tardanzas',
      'Inasistencias',
      '% asistencia',
      'Justificadas',
    ]);
    expect(filas[encabezado + 1]).toEqual([1, 'Huarote Aaron', 'dni-m1', 3, 1, 1, 88.9, '1/3']);
    expect(filas[encabezado + 2]).toEqual([2, 'Unda Leo', 'dni-m2', 3, 1, 1, '-', '-']);
  });

  it('para todo el año el periodo se llama «Todo el año» con el año de inicio', () => {
    const libro = armarLibroReporte(
      reporte([resumen(HUAROTE)], {
        id: ID_PERIODO_ANIO,
        orden: 0,
        inicio: '2026-03-01',
        fin: '2026-12-18',
      }),
      [detalleDe(HUAROTE)],
    );

    expect(libro.hojas[0].filas[1]).toEqual(['Periodo', 'Todo el año 2026']);
  });

  it('la hoja de un alumno lista fecha, día, estado, observación y justificación', () => {
    const libro = armarLibroReporte(reporte([resumen(HUAROTE)]), [
      detalleDe(HUAROTE, [
        { fecha: '2026-10-28', estado: 'PRESENTE', observacion: null, motivoJustificacion: null },
        {
          fecha: '2026-10-29',
          estado: 'AUSENTE',
          observacion: 'Llamó la madre',
          motivoJustificacion: 'CITA_MEDICA',
        },
        { fecha: '2026-10-30', estado: 'TARDANZA', observacion: null, motivoJustificacion: null },
        { fecha: '2026-11-02', estado: null, observacion: null, motivoJustificacion: null },
      ]),
    ]);

    const hoja = libro.hojas[1];
    expect(hoja.filas[0]).toEqual(['Estudiante', 'Huarote Aaron']);
    expect(hoja.filas[1]).toEqual(['DNI', 'dni-m1']);
    expect(hoja.filas[hoja.filaEncabezado]).toEqual([
      'Fecha',
      'Día',
      'Estado',
      'Observación',
      'Justificación',
    ]);
    expect(hoja.filas.slice(hoja.filaEncabezado + 1)).toEqual([
      ['28/10/2026', 'Miércoles', 'Presente', null, null],
      ['29/10/2026', 'Jueves', 'Inasistencia', 'Llamó la madre', 'Cita médica'],
      ['30/10/2026', 'Viernes', 'Tardanza', null, 'Sin justificar'],
      ['02/11/2026', 'Lunes', 'Sin registro', null, null],
    ]);
  });

  it('una observación que empieza con = se entrega como el texto original', () => {
    const libro = armarLibroReporte(reporte([resumen(HUAROTE)]), [
      detalleDe(HUAROTE, [
        {
          fecha: '2026-05-07',
          estado: 'TARDANZA',
          observacion: '=1+1 prueba',
          motivoJustificacion: null,
        },
      ]),
    ]);

    const hoja = libro.hojas[1];
    expect(hoja.filas[hoja.filaEncabezado + 1][3]).toBe('=1+1 prueba');
  });

  it('dos alumnos con el mismo nombre dan hojas con nombres distintos', () => {
    const gemelo1 = alumno('m1', 'Pérez', 'Juan');
    const gemelo2 = alumno('m2', 'Pérez', 'Juan');

    const libro = armarLibroReporte(reporte([resumen(gemelo1), resumen(gemelo2)]), [
      detalleDe(gemelo1),
      detalleDe(gemelo2),
    ]);

    const nombres = libro.hojas.map((h) => h.nombre);
    expect(new Set(nombres).size).toBe(nombres.length);
  });

  it('el nombre de una hoja respeta el límite de 31 caracteres y conserva su número', () => {
    const largo = alumno('m1', 'Apellidolargo'.repeat(5), 'Nombre');

    const libro = armarLibroReporte(reporte([resumen(largo)]), [detalleDe(largo)]);

    expect(libro.hojas[1].nombre.length).toBeLessThanOrEqual(31);
    expect(libro.hojas[1].nombre.startsWith('01 ')).toBe(true);
  });

  it('reemplaza los caracteres que Excel no admite en el nombre de una hoja', () => {
    const raro = alumno('m1', 'De/la:Cruz[1]', 'Ana?*');

    const libro = armarLibroReporte(reporte([resumen(raro)]), [detalleDe(raro)]);

    expect(libro.hojas[1].nombre).not.toMatch(/[\\/?*[\]:]/);
  });

  it('el nombre de una hoja no termina en apóstrofo', () => {
    const apostrofo = alumno('m1', "O'", "Neil'");

    const libro = armarLibroReporte(reporte([resumen(apostrofo)]), [detalleDe(apostrofo)]);

    expect(libro.hojas[1].nombre.endsWith("'")).toBe(false);
  });

  it('el archivo se llama reporte-asistencia-<sección>-bimestre-<n>.xlsx sin tildes ni espacios', () => {
    const libro = armarLibroReporte(reporte([resumen(HUAROTE)]), [detalleDe(HUAROTE)]);

    expect(libro.nombreArchivo).toBe('reporte-asistencia-3ro-de-secundaria-a-bimestre-4.xlsx');
  });

  it('para todo el año el archivo termina en todo-el-anio', () => {
    const libro = armarLibroReporte(
      reporte([resumen(HUAROTE)], { id: ID_PERIODO_ANIO, orden: 0 }),
      [detalleDe(HUAROTE)],
    );

    expect(libro.nombreArchivo).toBe('reporte-asistencia-3ro-de-secundaria-a-todo-el-anio.xlsx');
  });

  it('cada hoja trae un ancho por columna', () => {
    const libro = armarLibroReporte(reporte([resumen(HUAROTE)]), [detalleDe(HUAROTE)]);

    for (const hoja of libro.hojas) {
      const columnas = Math.max(...hoja.filas.map((fila) => fila.length));
      expect(hoja.anchos).toHaveLength(columnas);
    }
  });
});
