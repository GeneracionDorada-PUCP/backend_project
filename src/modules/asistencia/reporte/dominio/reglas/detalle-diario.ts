import type { AlumnoConfirmado } from '../../../compartido/dominio/tipos/asistencia-comun.types.js';
import type { DetalleDiarioAlumno, RegistroDetallado } from '../tipos/reporte.types.js';

/**
 * Arma el registro día por día de cada alumno. Las fechas son los días en que la sección tiene al menos
 * un registro hasta el corte, iguales para todos y en orden cronológico; si un alumno no tiene registro
 * uno de esos días, su estado queda en `null`.
 *
 * @param corte Último día que cuenta, `AAAA-MM-DD`.
 */
export function armarDetalleDiario(
  alumnos: readonly AlumnoConfirmado[],
  registros: readonly RegistroDetallado[],
  corte: string,
): DetalleDiarioAlumno[] {
  const vigentes = registros.filter((registro) => registro.fecha <= corte);
  const fechas = [...new Set(vigentes.map((registro) => registro.fecha))].sort();
  const porAlumnoYFecha = new Map(
    vigentes.map((registro) => [`${registro.matriculaId}|${registro.fecha}`, registro]),
  );

  return alumnos.map((alumno) => ({
    alumno,
    filas: fechas.map((fecha) => {
      const registro = porAlumnoYFecha.get(`${alumno.matriculaId}|${fecha}`);
      return {
        fecha,
        estado: registro?.estado ?? null,
        observacion: registro?.observacion ?? null,
        motivoJustificacion: registro?.motivoJustificacion ?? null,
      };
    }),
  }));
}
