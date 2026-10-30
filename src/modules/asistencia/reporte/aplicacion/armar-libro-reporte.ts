import type { AlumnoConfirmado } from '../../compartido/dominio/tipos/asistencia-comun.types.js';
import {
  ID_PERIODO_ANIO,
  type DetalleDiarioAlumno,
  type FilaDetalleDiario,
  type PeriodoAcademico,
  type ReporteDeAsistencia,
  type ResumenAlumno,
} from '../dominio/tipos/reporte.types.js';

export type CeldaDeLibro = string | number | null;

/** Hoja del Excel como celdas simples. `filaEncabezado` es la fila (desde 0) que se escribe en negrita. */
export interface HojaDeLibro {
  nombre: string;
  filas: CeldaDeLibro[][];
  anchos: number[];
  filaEncabezado: number;
}

export interface LibroDeReporte {
  nombreArchivo: string;
  hojas: HojaDeLibro[];
}

const LIMITE_NOMBRE_HOJA = 31;
const CARACTERES_NO_ADMITIDOS_EN_HOJA = /[\\/?*[\]:]/g;
const NOMBRE_HOJA_RESUMEN = 'Resumen';
const SIN_DATO = '-';

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ESTADOS = { PRESENTE: 'Presente', TARDANZA: 'Tardanza', AUSENTE: 'Inasistencia' } as const;
const MOTIVOS: Record<string, string> = {
  ENFERMEDAD: 'Enfermedad',
  CITA_MEDICA: 'Cita médica',
  EMERGENCIA_FAMILIAR: 'Emergencia familiar',
  FALLECIMIENTO_DE_FAMILIAR: 'Fallecimiento de un familiar',
  PROBLEMA_DE_TRANSPORTE: 'Problema de transporte',
  VIAJE_FAMILIAR: 'Viaje familiar',
  OTRO: 'Otro',
};

/** Muestra `AAAA-MM-DD` como `dd/mm/aaaa`, el formato con que el usuario lee las fechas. */
function aDiaMesAnio(fecha: string): string {
  return fecha.split('-').reverse().join('/');
}

function diaDeLaSemana(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return DIAS[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()];
}

function nombreCompleto(alumno: AlumnoConfirmado): string {
  return [alumno.apellidoPaterno, alumno.apellidoMaterno, alumno.nombres]
    .filter((parte): parte is string => Boolean(parte))
    .join(' ');
}

function etiquetaPeriodo(periodo: PeriodoAcademico | null): string {
  if (!periodo) {
    return 'Sin periodo';
  }
  const anio = periodo.inicio.slice(0, 4);
  return periodo.id === ID_PERIODO_ANIO
    ? `Todo el año ${anio}`
    : `Bimestre ${ROMANOS[periodo.orden - 1] ?? periodo.orden} - ${anio}`;
}

/** Minúsculas, sin tildes y con guiones: un texto que sirve en el nombre de un archivo. */
function paraArchivo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function nombreDeArchivo(reporte: ReporteDeAsistencia): string {
  const seccion = paraArchivo(`${reporte.seccion.grado} ${reporte.seccion.nombre}`);
  const periodo = reporte.periodo;
  const sufijo =
    !periodo
      ? 'sin-periodo'
      : periodo.id === ID_PERIODO_ANIO
        ? 'todo-el-anio'
        : `bimestre-${periodo.orden}`;
  return `reporte-asistencia-${seccion}-${sufijo}.xlsx`;
}

/**
 * Nombre de hoja válido en Excel: sin los caracteres que no admite, de hasta 31 caracteres y sin
 * apóstrofo al final. El número de orden al inicio lo hace único aunque dos alumnos se llamen igual, y
 * el recorte nunca se lo quita.
 */
function nombreDeHoja(numero: number, alumno: AlumnoConfirmado): string {
  const prefijo = String(numero).padStart(2, '0');
  const nombre = `${prefijo} ${nombreCompleto(alumno)}`
    .replace(CARACTERES_NO_ADMITIDOS_EN_HOJA, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, LIMITE_NOMBRE_HOJA)
    .replace(/['\s]+$/g, '');
  return nombre;
}

function justificacion(fila: FilaDetalleDiario): string | null {
  if (fila.estado !== 'TARDANZA' && fila.estado !== 'AUSENTE') {
    return null;
  }
  return fila.motivoJustificacion
    ? (MOTIVOS[fila.motivoJustificacion] ?? fila.motivoJustificacion)
    : 'Sin justificar';
}

function filaDeResumen(numero: number, resumen: ResumenAlumno): CeldaDeLibro[] {
  return [
    numero,
    nombreCompleto(resumen),
    resumen.dni,
    resumen.presentes,
    resumen.tardanzas,
    resumen.inasistencias,
    resumen.porcentajeAsistencia ?? SIN_DATO,
    resumen.incidencias === 0 ? SIN_DATO : `${resumen.justificadas}/${resumen.incidencias}`,
  ];
}

function anchosPara(filas: CeldaDeLibro[][]): number[] {
  const columnas = Math.max(0, ...filas.map((fila) => fila.length));
  return Array.from({ length: columnas }, (_, columna) => {
    const mayor = Math.max(
      ...filas.map((fila) => String(fila[columna] ?? '').length),
    );
    return Math.min(Math.max(mayor + 2, 10), 60);
  });
}

function hojaResumen(reporte: ReporteDeAsistencia): HojaDeLibro {
  const filas: CeldaDeLibro[][] = [
    ['Sección', `${reporte.seccion.grado} ${reporte.seccion.nombre}`],
    ['Periodo', etiquetaPeriodo(reporte.periodo)],
    ['Datos al', reporte.fechaCorte ? aDiaMesAnio(reporte.fechaCorte) : SIN_DATO],
    [],
    [
      'N.º',
      'Estudiante',
      'DNI',
      'Presentes',
      'Tardanzas',
      'Inasistencias',
      '% asistencia',
      'Justificadas',
    ],
    ...reporte.alumnos.map((resumen, i) => filaDeResumen(i + 1, resumen)),
  ];
  return { nombre: NOMBRE_HOJA_RESUMEN, filas, anchos: anchosPara(filas), filaEncabezado: 4 };
}

function hojaDeAlumno(numero: number, { alumno, filas: dias }: DetalleDiarioAlumno): HojaDeLibro {
  const filas: CeldaDeLibro[][] = [
    ['Estudiante', nombreCompleto(alumno)],
    ['DNI', alumno.dni],
    [],
    ['Fecha', 'Día', 'Estado', 'Observación', 'Justificación'],
    ...dias.map((dia) => [
      aDiaMesAnio(dia.fecha),
      diaDeLaSemana(dia.fecha),
      dia.estado ? ESTADOS[dia.estado] : 'Sin registro',
      dia.observacion,
      justificacion(dia),
    ]),
  ];
  return { nombre: nombreDeHoja(numero, alumno), filas, anchos: anchosPara(filas), filaEncabezado: 3 };
}

/**
 * Arma el contenido del Excel: una hoja «Resumen» con los totales por alumno y, a continuación, una hoja
 * por alumno con su registro día por día. Solo produce celdas simples; escribirlas es de la infraestructura.
 */
export function armarLibroReporte(
  reporte: ReporteDeAsistencia,
  detalle: readonly DetalleDiarioAlumno[],
): LibroDeReporte {
  return {
    nombreArchivo: nombreDeArchivo(reporte),
    hojas: [hojaResumen(reporte), ...detalle.map((d, i) => hojaDeAlumno(i + 1, d))],
  };
}
