import { describe, expect, it } from 'vitest';
import type { AlumnoConfirmado } from '../../../../compartido/dominio/tipos/asistencia-comun.types.js';
import type { RegistroDetallado } from '../../tipos/reporte.types.js';
import { armarDetalleDiario } from '../detalle-diario.js';

const CORTE = '2026-10-29';

function alumno(matriculaId: string): AlumnoConfirmado {
  return {
    matriculaId,
    nombres: matriculaId,
    apellidoPaterno: 'Apellido',
    apellidoMaterno: null,
    dni: matriculaId,
  };
}

function registro(
  matriculaId: string,
  fecha: string,
  estado: RegistroDetallado['estado'],
  extra: Partial<RegistroDetallado> = {},
): RegistroDetallado {
  return { matriculaId, fecha, estado, observacion: null, motivoJustificacion: null, ...extra };
}

describe('armarDetalleDiario', () => {
  it('las filas son los días con registro de la sección, ordenados por fecha y los mismos para todos', () => {
    const registros = [
      registro('m1', '2026-03-04', 'PRESENTE'),
      registro('m1', '2026-03-02', 'PRESENTE'),
      registro('m2', '2026-03-03', 'AUSENTE'),
    ];

    const detalle = armarDetalleDiario([alumno('m1'), alumno('m2')], registros, CORTE);

    const fechas = (i: number) => detalle[i].filas.map((fila) => fila.fecha);
    expect(fechas(0)).toEqual(['2026-03-02', '2026-03-03', '2026-03-04']);
    expect(fechas(1)).toEqual(fechas(0));
  });

  it('un alumno sin registro en un día de la sección queda con estado nulo', () => {
    const registros = [
      registro('m1', '2026-03-02', 'PRESENTE'),
      registro('m1', '2026-03-03', 'PRESENTE'),
    ];

    const [, detalleM2] = armarDetalleDiario([alumno('m1'), alumno('m2')], registros, CORTE);

    expect(detalleM2.filas).toEqual([
      { fecha: '2026-03-02', estado: null, observacion: null, motivoJustificacion: null },
      { fecha: '2026-03-03', estado: null, observacion: null, motivoJustificacion: null },
    ]);
  });

  it('conserva la observación y el motivo de la justificación de cada día', () => {
    const registros = [
      registro('m1', '2026-03-02', 'AUSENTE', {
        observacion: 'Llamó la madre',
        motivoJustificacion: 'ENFERMEDAD',
      }),
    ];

    const [detalle] = armarDetalleDiario([alumno('m1')], registros, CORTE);

    expect(detalle.filas[0]).toEqual({
      fecha: '2026-03-02',
      estado: 'AUSENTE',
      observacion: 'Llamó la madre',
      motivoJustificacion: 'ENFERMEDAD',
    });
  });

  it('no incluye días posteriores al corte', () => {
    const registros = [
      registro('m1', '2026-10-29', 'PRESENTE'),
      registro('m1', '2026-10-30', 'PRESENTE'),
    ];

    const [detalle] = armarDetalleDiario([alumno('m1')], registros, '2026-10-29');

    expect(detalle.filas.map((fila) => fila.fecha)).toEqual(['2026-10-29']);
  });

  it('conserva el orden de los alumnos y los entrega aunque no tengan registros', () => {
    const detalle = armarDetalleDiario([alumno('m2'), alumno('m1')], [], CORTE);

    expect(detalle.map((d) => d.alumno.matriculaId)).toEqual(['m2', 'm1']);
    expect(detalle.every((d) => d.filas.length === 0)).toBe(true);
  });
});
