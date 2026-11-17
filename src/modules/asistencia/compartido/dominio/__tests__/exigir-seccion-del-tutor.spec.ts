import { describe, expect, it } from 'vitest';
import { CodigoErrorAsistencia } from '../errores/codigo-error-asistencia.js';
import { ErrorAsistencia } from '../errores/error-asistencia.js';
import { exigirSeccionDelTutor } from '../exigir-seccion-del-tutor.js';
import type { SeccionDelTutor } from '../tipos/asistencia-comun.types.js';

const SECCION: SeccionDelTutor = {
  id: 'seccion-1',
  nombre: 'A',
  grado: '3.° de secundaria',
  anioInicio: '2026-03-01',
  anioFin: '2026-12-20',
  tutorActivo: true,
};

function codigoDelError(accion: () => unknown): CodigoErrorAsistencia | undefined {
  try {
    accion();
  } catch (error) {
    return error instanceof ErrorAsistencia ? error.codigo : undefined;
  }
  return undefined;
}

describe('exigirSeccionDelTutor', () => {
  it('devuelve la sección si existe y su tutor está activo', () => {
    expect(exigirSeccionDelTutor(SECCION)).toBe(SECCION);
  });

  it('sin sección lanza SIN_SECCION_TUTOR', () => {
    expect(codigoDelError(() => exigirSeccionDelTutor(null))).toBe(
      CodigoErrorAsistencia.SIN_SECCION_TUTOR,
    );
  });

  it('con el tutor inactivo lanza TUTOR_INACTIVO, que dice que su perfil está inactivo', () => {
    const inactiva = { ...SECCION, tutorActivo: false };

    expect(codigoDelError(() => exigirSeccionDelTutor(inactiva))).toBe(
      CodigoErrorAsistencia.TUTOR_INACTIVO,
    );
    expect(ErrorAsistencia.tutorInactivo().message).toContain('inactivo');
  });
});
