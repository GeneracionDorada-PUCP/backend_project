import { describe, expect, it } from 'vitest';
import { AsignacionCursoEntity } from '../../modelo/asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../../modelo/bloque-horario.entity.js';
import { DiaSemana } from '../../modelo/dia-semana.js';
import { ReglaCompletitud } from '../regla-completitud.js';
import { EstadoCurso } from '../../modelo/estado-curso.js';

const regla = new ReglaCompletitud();

function asignacionConBloques(componenteId: string, cantidad: number): AsignacionCursoEntity {
  const bloques = Array.from(
    { length: cantidad },
    (_, indice) => new BloqueHorarioEntity(DiaSemana.LUNES, `f${indice + 1}`),
  );
  return new AsignacionCursoEntity(componenteId, 'd1', bloques);
}

describe('ReglaCompletitud: docente del curso', () => {
  it('un curso con clases muestra su docente', () => {
    const resultado = regla.evaluar(
      [asignacionConBloques('mat', 2)],
      [{ componenteId: 'mat', nombre: 'Matemática', horasSemanales: 2 }],
    );

    expect(resultado.cursos[0]?.docenteId).toBe('d1');
  });

  it('un curso que se quedó sin clases ya no muestra docente', () => {
    const resultado = regla.evaluar(
      [asignacionConBloques('mat', 0)],
      [{ componenteId: 'mat', nombre: 'Matemática', horasSemanales: 2 }],
    );

    expect(resultado.cursos[0]?.docenteId).toBeNull();
  });
});

describe('ReglaCompletitud', () => {
  it('está completo cuando cada curso tiene exactamente sus horas semanales', () => {
    const resultado = regla.evaluar(
      [asignacionConBloques('mat', 3), asignacionConBloques('com', 2)],
      [
        { componenteId: 'mat', nombre: 'Matemática', horasSemanales: 3 },
        { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 2 },
      ],
    );

    expect(resultado.completo).toBe(true);
    expect(resultado.cursos.every((curso) => curso.estado === EstadoCurso.COMPLETO)).toBe(true);
  });

  it('marca como incompleto un curso con menos horas, o sin asignar', () => {
    const resultado = regla.evaluar(
      [asignacionConBloques('mat', 2)],
      [
        { componenteId: 'mat', nombre: 'Matemática', horasSemanales: 3 },
        { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 2 },
      ],
    );

    expect(resultado.completo).toBe(false);
    expect(resultado.cursos.map((curso) => curso.estado)).toEqual([
      EstadoCurso.INCOMPLETO,
      EstadoCurso.INCOMPLETO,
    ]);
    expect(resultado.cursos[1].horasAsignadas).toBe(0);
    expect(resultado.cursos[1].docenteId).toBeNull();
  });

  it('marca como excedido un curso con más horas de las que le corresponden', () => {
    const resultado = regla.evaluar(
      [asignacionConBloques('mat', 4)],
      [{ componenteId: 'mat', nombre: 'Matemática', horasSemanales: 3 }],
    );

    expect(resultado.completo).toBe(false);
    expect(resultado.cursos[0].estado).toBe(EstadoCurso.EXCEDIDO);
  });

  it('no permite completar un horario con un curso sin horas definidas', () => {
    const resultado = regla.evaluar(
      [asignacionConBloques('mat', 3)],
      [
        { componenteId: 'mat', nombre: 'Matemática', horasSemanales: 3 },
        { componenteId: 'ing', nombre: 'Inglés', horasSemanales: null },
      ],
    );

    expect(resultado.completo).toBe(false);
    expect(resultado.cursos[1].estado).toBe(EstadoCurso.SIN_HORAS_DEFINIDAS);
  });

  it('no está completo si el grado no tiene cursos', () => {
    expect(regla.evaluar([], []).completo).toBe(false);
  });
});
