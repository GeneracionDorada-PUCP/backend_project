import { describe, expect, it } from 'vitest';
import { CodigoErrorAsistencia } from '../../../../compartido/dominio/errores/codigo-error-asistencia.js';
import { ErrorAsistencia } from '../../../../compartido/dominio/errores/error-asistencia.js';
import type { DatosRegistro, EstadoAsistencia } from '../../tipos/asistencia.types.js';
import { planificarCorreccion } from '../planificar-correccion.js';

const existentes = new Map<string, DatosRegistro>([
  ['m1', { estado: 'PRESENTE', observacion: null }],
  ['m2', { estado: 'AUSENTE', observacion: 'Enfermo' }],
  ['anulada', { estado: 'PRESENTE', observacion: null }],
]);
// 'anulada' conserva su registro pero ya no es una matrícula confirmada.
const confirmadas = new Set(['m1', 'm2', 'm3']);

function capturar(accion: () => void): ErrorAsistencia {
  try {
    accion();
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorAsistencia);
    return error as ErrorAsistencia;
  }
  return expect.unreachable();
}

describe('planificarCorreccion', () => {
  it('un valor igual al guardado no genera cambio', () => {
    const plan = planificarCorreccion(existentes, confirmadas, [
      { matriculaId: 'm1', estado: 'PRESENTE' },
      { matriculaId: 'm2', estado: 'AUSENTE', observacion: 'Enfermo' },
    ]);

    expect(plan).toEqual({ crear: [], actualizar: [] });
  });

  it('un estado nulo cuenta como sin cambio de estado y no falla', () => {
    // El DTO ya lo rechaza; aquí se protege la regla por si llega un null por otra vía.
    const sinEstado = null as unknown as EstadoAsistencia;

    const plan = planificarCorreccion(existentes, confirmadas, [
      { matriculaId: 'm1', estado: sinEstado },
      { matriculaId: 'm2', estado: sinEstado, observacion: 'Con permiso' },
    ]);

    expect(plan.crear).toEqual([]);
    expect(plan.actualizar).toEqual([{ matriculaId: 'm2', observacion: 'Con permiso' }]);
    expect(plan.actualizar[0]).not.toHaveProperty('estado');
  });

  it('cambiar solo la observación actualiza sin enviar el estado', () => {
    const plan = planificarCorreccion(existentes, confirmadas, [
      { matriculaId: 'm1', observacion: 'Llegó con permiso' },
    ]);

    expect(plan.crear).toEqual([]);
    expect(plan.actualizar).toEqual([{ matriculaId: 'm1', observacion: 'Llegó con permiso' }]);
    expect(plan.actualizar[0]).not.toHaveProperty('estado');
  });

  it('cambiar solo el estado actualiza sin enviar la observación', () => {
    const plan = planificarCorreccion(existentes, confirmadas, [
      { matriculaId: 'm2', estado: 'TARDANZA' },
    ]);

    expect(plan.actualizar).toEqual([{ matriculaId: 'm2', estado: 'TARDANZA' }]);
    expect(plan.actualizar[0]).not.toHaveProperty('observacion');
  });

  it('una observación vacía borra la guardada', () => {
    const plan = planificarCorreccion(existentes, confirmadas, [
      { matriculaId: 'm2', observacion: '   ' },
    ]);

    expect(plan.actualizar).toEqual([{ matriculaId: 'm2', observacion: null }]);
  });

  it('una matrícula confirmada sin registro y con estado va a crear', () => {
    const plan = planificarCorreccion(existentes, confirmadas, [
      { matriculaId: 'm3', estado: 'TARDANZA', observacion: ' Tráfico ' },
    ]);

    expect(plan.actualizar).toEqual([]);
    expect(plan.crear).toEqual([{ matriculaId: 'm3', estado: 'TARDANZA', observacion: 'Tráfico' }]);
  });

  it('crear sin estado lanza ESTADO_OBLIGATORIO', () => {
    const error = capturar(() =>
      planificarCorreccion(existentes, confirmadas, [{ matriculaId: 'm3', observacion: 'Hola' }]),
    );

    expect(error.codigo).toBe(CodigoErrorAsistencia.ESTADO_OBLIGATORIO);
  });

  it('una matrícula fuera de las confirmadas lanza MATRICULA_AJENA', () => {
    const error = capturar(() =>
      planificarCorreccion(existentes, confirmadas, [{ matriculaId: 'x9', estado: 'PRESENTE' }]),
    );

    expect(error.codigo).toBe(CodigoErrorAsistencia.MATRICULA_AJENA);
  });

  it('el registro de una matrícula anulada no se toca si no viene en los cambios', () => {
    const plan = planificarCorreccion(existentes, confirmadas, [
      { matriculaId: 'm1', estado: 'TARDANZA' },
    ]);

    expect(plan.actualizar.map((cambio) => cambio.matriculaId)).toEqual(['m1']);
    expect(plan.crear).toEqual([]);
  });

  it('un cambio sobre una matrícula anulada lanza MATRICULA_AJENA', () => {
    const error = capturar(() =>
      planificarCorreccion(existentes, confirmadas, [
        { matriculaId: 'anulada', estado: 'AUSENTE' },
      ]),
    );

    expect(error.codigo).toBe(CodigoErrorAsistencia.MATRICULA_AJENA);
  });
});
