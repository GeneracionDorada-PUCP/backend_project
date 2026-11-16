import { describe, expect, it } from 'vitest';
import type { AlumnoConfirmado } from '../../../../compartido/dominio/tipos/asistencia-comun.types.js';
import type { RegistroDetallado, ResumenAlumno } from '../../tipos/reporte.types.js';
import { calcularResumenAlumnos, calcularResumenSeccion } from '../resumen-asistencia.js';

const CORTE = '2026-10-29';

function alumno(matriculaId: string): AlumnoConfirmado {
  return {
    matriculaId,
    nombres: `Nombre ${matriculaId}`,
    apellidoPaterno: `Apellido ${matriculaId}`,
    apellidoMaterno: null,
    dni: `dni-${matriculaId}`,
  };
}

function registro(
  matriculaId: string,
  fecha: string,
  estado: RegistroDetallado['estado'],
  motivoJustificacion: string | null = null,
): RegistroDetallado {
  return { matriculaId, fecha, estado, observacion: null, motivoJustificacion };
}

/** `cantidad` días consecutivos de marzo de 2026 con el mismo estado. */
function dias(
  matriculaId: string,
  cantidad: number,
  estado: RegistroDetallado['estado'],
  desde = 1,
) {
  return Array.from({ length: cantidad }, (_, i) =>
    registro(matriculaId, `2026-03-${String(desde + i).padStart(2, '0')}`, estado),
  );
}

describe('calcularResumenAlumnos', () => {
  it('18 presentes, 1 tardanza y 1 inasistencia dan 95 % porque la tardanza cuenta como asistencia', () => {
    const registros = [
      ...dias('m1', 18, 'PRESENTE', 1),
      registro('m1', '2026-03-19', 'TARDANZA'),
      registro('m1', '2026-03-20', 'AUSENTE'),
    ];

    const [resumen] = calcularResumenAlumnos([alumno('m1')], registros, CORTE);

    expect(resumen).toMatchObject({
      presentes: 18,
      tardanzas: 1,
      inasistencias: 1,
      diasConRegistro: 20,
      porcentajeAsistencia: 95,
      incidencias: 2,
    });
  });

  it('redondea el porcentaje a un decimal', () => {
    const registros = [...dias('m1', 2, 'PRESENTE'), registro('m1', '2026-03-03', 'AUSENTE')];

    const [resumen] = calcularResumenAlumnos([alumno('m1')], registros, CORTE);

    expect(resumen.porcentajeAsistencia).toBe(66.7);
  });

  it('un alumno sin registros queda con porcentaje nulo y cero días', () => {
    const [resumen] = calcularResumenAlumnos([alumno('m1')], [], CORTE);

    expect(resumen).toMatchObject({
      presentes: 0,
      tardanzas: 0,
      inasistencias: 0,
      diasConRegistro: 0,
      porcentajeAsistencia: null,
      incidencias: 0,
      justificadas: 0,
    });
  });

  it('los registros posteriores al corte no cuentan', () => {
    const registros = [
      registro('m1', '2026-10-28', 'PRESENTE'),
      registro('m1', '2026-10-29', 'AUSENTE'),
      registro('m1', '2026-10-30', 'AUSENTE'),
    ];

    const [resumen] = calcularResumenAlumnos([alumno('m1')], registros, '2026-10-29');

    expect(resumen).toMatchObject({
      diasConRegistro: 2,
      inasistencias: 1,
      porcentajeAsistencia: 50,
    });
  });

  it('cuenta cuántas incidencias están justificadas, separadas por tipo', () => {
    const registros = [
      registro('m1', '2026-03-02', 'AUSENTE', 'ENFERMEDAD'),
      registro('m1', '2026-03-03', 'AUSENTE'),
      registro('m1', '2026-03-04', 'TARDANZA', 'CITA_MEDICA'),
      registro('m1', '2026-03-05', 'PRESENTE'),
    ];

    const [resumen] = calcularResumenAlumnos([alumno('m1')], registros, CORTE);

    expect(resumen).toMatchObject({
      incidencias: 3,
      justificadas: 2,
      inasistenciasJustificadas: 1,
      tardanzasJustificadas: 1,
    });
  });

  it('un día sin registro de un alumno no lo afecta y no cambia la cuenta de otro', () => {
    const registros = [
      ...dias('m1', 5, 'PRESENTE'),
      ...dias('m2', 3, 'PRESENTE', 3), // se matriculó después
    ];

    const resumenes = calcularResumenAlumnos([alumno('m1'), alumno('m2')], registros, CORTE);

    expect(resumenes.map((r) => r.diasConRegistro)).toEqual([5, 3]);
    expect(resumenes.map((r) => r.porcentajeAsistencia)).toEqual([100, 100]);
  });

  it('conserva el orden de los alumnos recibidos y sus datos personales', () => {
    const resumenes = calcularResumenAlumnos([alumno('m2'), alumno('m1')], [], CORTE);

    expect(resumenes.map((r) => r.matriculaId)).toEqual(['m2', 'm1']);
    expect(resumenes[0]).toMatchObject({ nombres: 'Nombre m2', dni: 'dni-m2' });
  });
});

describe('calcularResumenSeccion', () => {
  function resumenAlumno(parcial: Partial<ResumenAlumno>): ResumenAlumno {
    return {
      ...alumno('m'),
      presentes: 0,
      tardanzas: 0,
      inasistencias: 0,
      diasConRegistro: 0,
      porcentajeAsistencia: null,
      incidencias: 0,
      justificadas: 0,
      inasistenciasJustificadas: 0,
      tardanzasJustificadas: 0,
      ...parcial,
    };
  }

  it('suma inasistencias y tardanzas con sus pendientes de justificar', () => {
    const resumen = calcularResumenSeccion([
      resumenAlumno({
        inasistencias: 2,
        inasistenciasJustificadas: 1,
        tardanzas: 1,
        incidencias: 3,
        justificadas: 1,
      }),
      resumenAlumno({
        inasistencias: 1,
        tardanzas: 2,
        tardanzasJustificadas: 1,
        incidencias: 3,
        justificadas: 1,
      }),
    ]);

    expect(resumen).toMatchObject({
      totalInasistencias: 3,
      inasistenciasSinJustificar: 2,
      totalTardanzas: 3,
      tardanzasSinJustificar: 2,
      incidencias: 6,
      justificadas: 2,
    });
  });

  it('el porcentaje de justificadas es sobre las incidencias de toda la sección, con un decimal', () => {
    const resumen = calcularResumenSeccion([
      resumenAlumno({ incidencias: 3, justificadas: 1 }),
      resumenAlumno({ incidencias: 0, justificadas: 0 }),
    ]);

    expect(resumen.porcentajeJustificadas).toBe(33.3);
  });

  it('sin incidencias el porcentaje de justificadas es nulo', () => {
    expect(calcularResumenSeccion([resumenAlumno({})]).porcentajeJustificadas).toBeNull();
  });

  it('una sección sin alumnos da ceros y porcentaje nulo', () => {
    expect(calcularResumenSeccion([])).toEqual({
      totalInasistencias: 0,
      inasistenciasSinJustificar: 0,
      totalTardanzas: 0,
      tardanzasSinJustificar: 0,
      incidencias: 0,
      justificadas: 0,
      porcentajeJustificadas: null,
    });
  });
});
