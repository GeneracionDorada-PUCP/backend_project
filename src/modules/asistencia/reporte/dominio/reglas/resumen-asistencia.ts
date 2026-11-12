import type { AlumnoConfirmado } from '../../../compartido/dominio/tipos/asistencia-comun.types.js';
import type { RegistroDetallado, ResumenAlumno, ResumenSeccion } from '../tipos/reporte.types.js';

/** Porcentaje con un decimal; `null` cuando no hay base sobre la que calcularlo. */
function porcentaje(cantidad: number, total: number): number | null {
  return total === 0 ? null : Math.round((cantidad / total) * 1000) / 10;
}

function sumar(resumenes: readonly ResumenAlumno[], campo: keyof ResumenAlumno): number {
  return resumenes.reduce((total, resumen) => total + Number(resumen[campo]), 0);
}

/** Registros hasta la fecha de corte, agrupados por matrícula. */
function agruparPorMatricula(
  registros: readonly RegistroDetallado[],
  corte: string,
): Map<string, RegistroDetallado[]> {
  const porMatricula = new Map<string, RegistroDetallado[]>();
  for (const registro of registros) {
    if (registro.fecha > corte) {
      continue;
    }
    porMatricula.set(registro.matriculaId, [
      ...(porMatricula.get(registro.matriculaId) ?? []),
      registro,
    ]);
  }
  return porMatricula;
}

/** Cantidad de registros con ese estado; con `soloJustificadas`, solo los que tienen motivo. */
function contar(
  registros: readonly RegistroDetallado[],
  estado: RegistroDetallado['estado'],
  soloJustificadas = false,
): number {
  return registros.filter(
    (r) => r.estado === estado && (!soloJustificadas || r.motivoJustificacion !== null),
  ).length;
}

/** Totales de un alumno con sus propios registros. */
function resumenDe(alumno: AlumnoConfirmado, propios: readonly RegistroDetallado[]): ResumenAlumno {
  const presentes = contar(propios, 'PRESENTE');
  const tardanzas = contar(propios, 'TARDANZA');
  const inasistencias = contar(propios, 'AUSENTE');
  const tardanzasJustificadas = contar(propios, 'TARDANZA', true);
  const inasistenciasJustificadas = contar(propios, 'AUSENTE', true);

  return {
    ...alumno,
    presentes,
    tardanzas,
    inasistencias,
    diasConRegistro: propios.length,
    porcentajeAsistencia: porcentaje(presentes + tardanzas, propios.length),
    incidencias: tardanzas + inasistencias,
    justificadas: tardanzasJustificadas + inasistenciasJustificadas,
    inasistenciasJustificadas,
    tardanzasJustificadas,
  };
}

/**
 * Calcula los totales de cada alumno con los registros hasta la fecha de corte. La tardanza cuenta como
 * asistencia; un día sin registro de un alumno no cuenta ni a favor ni en contra. Una incidencia es una
 * tardanza o una inasistencia, y está justificada si tiene motivo de justificación.
 *
 * @param corte Último día que cuenta, `AAAA-MM-DD`.
 */
export function calcularResumenAlumnos(
  alumnos: readonly AlumnoConfirmado[],
  registros: readonly RegistroDetallado[],
  corte: string,
): ResumenAlumno[] {
  const porMatricula = agruparPorMatricula(registros, corte);
  return alumnos.map((alumno) => resumenDe(alumno, porMatricula.get(alumno.matriculaId) ?? []));
}

/** Suma los totales de los alumnos para las tarjetas del reporte. */
export function calcularResumenSeccion(alumnos: readonly ResumenAlumno[]): ResumenSeccion {
  const totalInasistencias = sumar(alumnos, 'inasistencias');
  const totalTardanzas = sumar(alumnos, 'tardanzas');
  const incidencias = sumar(alumnos, 'incidencias');
  const justificadas = sumar(alumnos, 'justificadas');
  return {
    totalInasistencias,
    inasistenciasSinJustificar: totalInasistencias - sumar(alumnos, 'inasistenciasJustificadas'),
    totalTardanzas,
    tardanzasSinJustificar: totalTardanzas - sumar(alumnos, 'tardanzasJustificadas'),
    incidencias,
    justificadas,
    porcentajeJustificadas: porcentaje(justificadas, incidencias),
  };
}
