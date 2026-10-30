import { describe, expect, it } from 'vitest';
import { CodigoErrorAsistencia } from '../../../../compartido/dominio/errores/codigo-error-asistencia.js';
import { ErrorAsistencia } from '../../../../compartido/dominio/errores/error-asistencia.js';
import type { RegistroEntrada } from '../../tipos/asistencia.types.js';
import { validarDiaCompleto } from '../validar-dia-completo.js';

const entradas = (...matriculas: string[]): RegistroEntrada[] =>
  matriculas.map((matriculaId) => ({ matriculaId, estado: 'PRESENTE' }));

function capturar(accion: () => void): ErrorAsistencia {
  try {
    accion();
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorAsistencia);
    return error as ErrorAsistencia;
  }
  return expect.unreachable();
}

describe('validarDiaCompleto', () => {
  it('no lanza si las matrículas coinciden exactamente, en cualquier orden', () => {
    expect(() => validarDiaCompleto(['m1', 'm2'], entradas('m2', 'm1'))).not.toThrow();
  });

  it('lanza ALUMNOS_INCOMPLETOS con las matrículas que faltan', () => {
    const error = capturar(() => validarDiaCompleto(['m1', 'm2'], entradas('m1')));

    expect(error.codigo).toBe(CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS);
    expect(error.detalle).toEqual({ faltan: ['m2'], sobran: [] });
  });

  it('lanza ALUMNOS_INCOMPLETOS con las matrículas que sobran', () => {
    const error = capturar(() => validarDiaCompleto(['m1'], entradas('m1', 'm9')));

    expect(error.codigo).toBe(CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS);
    expect(error.detalle).toEqual({ faltan: [], sobran: ['m9'] });
  });

  it('lanza ALUMNOS_INCOMPLETOS si una matrícula se repite', () => {
    const error = capturar(() => validarDiaCompleto(['m1', 'm2'], entradas('m1', 'm2', 'm2')));

    expect(error.codigo).toBe(CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS);
    expect(error.detalle).toEqual({ faltan: [], sobran: ['m2'] });
  });

  it('lanza SECCION_SIN_ALUMNOS si la lista esperada está vacía', () => {
    const error = capturar(() => validarDiaCompleto([], entradas('m1')));

    expect(error.codigo).toBe(CodigoErrorAsistencia.SECCION_SIN_ALUMNOS);
  });
});
