import { describe, expect, it } from 'vitest';
import { AsignacionCursoEntity } from '../../modelo/asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../../modelo/bloque-horario.entity.js';
import { DiaSemana } from '../../modelo/dia-semana.js';
import { EstadoHorario } from '../../modelo/estado-horario.js';
import type { DocenteResumen } from '../../tipos/consultas.types.js';
import type { AvanceCurso } from '../../tipos/horario.types.js';
import { ReglaAdvertencias, type EntradaAdvertencias } from '../regla-advertencias.js';
import { CodigoAdvertencia } from '../../modelo/codigo-advertencia.js';
import { EstadoCurso } from '../../modelo/estado-curso.js';

const regla = new ReglaAdvertencias();

function asignacion(componenteId: string, docenteId: string, horas: number): AsignacionCursoEntity {
  const bloques = Array.from(
    { length: horas },
    (_, indice) => new BloqueHorarioEntity(DiaSemana.LUNES, `f${indice + 1}`),
  );
  return new AsignacionCursoEntity(componenteId, docenteId, bloques);
}

function avance(parcial: Partial<AvanceCurso> & { componenteId: string }): AvanceCurso {
  return {
    nombre: parcial.componenteId,
    horasRequeridas: 2,
    horasAsignadas: 2,
    docenteId: 'd1',
    estado: EstadoCurso.COMPLETO,
    ...parcial,
  };
}

const DOCENTE_ACTIVO: DocenteResumen = { id: 'd1', nombre: 'Ana Torres', disponible: true };

function entrada(parcial: Partial<EntradaAdvertencias> = {}): EntradaAdvertencias {
  return {
    estado: EstadoHorario.BORRADOR,
    asignaciones: [asignacion('mat', 'd1', 2)],
    avances: [avance({ componenteId: 'mat', nombre: 'Matemática' })],
    docentes: [DOCENTE_ACTIVO],
    nombresCursosFueraDelGrado: new Map(),
    ...parcial,
  };
}

describe('ReglaAdvertencias', () => {
  it('no avisa nada cuando el horario está al día', () => {
    expect(regla.evaluar(entrada())).toEqual([]);
  });

  describe('docentes', () => {
    it('avisa si el docente fue desactivado y nombra al docente y al curso', () => {
      const resultado = regla.evaluar(
        entrada({ docentes: [{ ...DOCENTE_ACTIVO, disponible: false }] }),
      );

      expect(resultado).toEqual([
        {
          codigo: CodigoAdvertencia.DOCENTE_NO_DISPONIBLE,
          mensaje: 'Ana Torres ya no se encuentra disponible; cambie el docente de Matemática',
          componenteId: 'mat',
          docenteId: 'd1',
        },
      ]);
    });

    it('avisa si el docente ya no figura entre los resúmenes', () => {
      const resultado = regla.evaluar(entrada({ docentes: [] }));

      expect(resultado).toHaveLength(1);
      expect(resultado[0]?.codigo).toBe(CodigoAdvertencia.DOCENTE_NO_DISPONIBLE);
    });

    it('ignora a un docente desactivado cuyo curso no tiene clases', () => {
      const resultado = regla.evaluar(
        entrada({
          asignaciones: [asignacion('mat', 'd1', 0)],
          avances: [
            avance({ componenteId: 'mat', horasAsignadas: 0, estado: EstadoCurso.INCOMPLETO }),
          ],
          docentes: [{ ...DOCENTE_ACTIVO, disponible: false }],
        }),
      );

      expect(resultado).toEqual([]);
    });
  });

  describe('cursos fuera del grado', () => {
    it('avisa de un curso con clases que ya no está entre los del grado', () => {
      const resultado = regla.evaluar(
        entrada({
          asignaciones: [asignacion('mat', 'd1', 2), asignacion('arte', 'd1', 1)],
          nombresCursosFueraDelGrado: new Map([['arte', 'Arte y Cultura']]),
        }),
      );

      expect(resultado).toEqual([
        {
          codigo: CodigoAdvertencia.CURSO_FUERA_DEL_GRADO,
          mensaje: 'Arte y Cultura ya no corresponde a este grado; libere sus clases',
          componenteId: 'arte',
        },
      ]);
    });

    it('si no se conoce el nombre usa un texto genérico', () => {
      const resultado = regla.evaluar(
        entrada({ asignaciones: [asignacion('mat', 'd1', 2), asignacion('arte', 'd1', 1)] }),
      );

      expect(resultado[0]?.mensaje).toContain('el curso ya no corresponde a este grado');
    });

    it('no avisa de un curso fuera del grado que ya no tiene clases', () => {
      const resultado = regla.evaluar(
        entrada({ asignaciones: [asignacion('mat', 'd1', 2), asignacion('arte', 'd1', 0)] }),
      );

      expect(resultado).toEqual([]);
    });
  });

  describe('horas modificadas', () => {
    it('avisa de un curso con más horas de las que ahora exige, en cualquier estado', () => {
      const excedido = avance({
        componenteId: 'mat',
        nombre: 'Matemática',
        horasRequeridas: 1,
        horasAsignadas: 2,
        estado: EstadoCurso.EXCEDIDO,
      });

      for (const estado of [EstadoHorario.BORRADOR, EstadoHorario.PUBLICADO]) {
        const resultado = regla.evaluar(entrada({ estado, avances: [excedido] }));

        expect(resultado).toEqual([
          expect.objectContaining({
            codigo: CodigoAdvertencia.HORAS_MODIFICADAS,
            componenteId: 'mat',
          }),
        ]);
      }
    });

    it('en borrador no avisa de un curso incompleto: es parte de armar el horario', () => {
      const resultado = regla.evaluar(
        entrada({
          avances: [
            avance({ componenteId: 'mat', horasAsignadas: 1, estado: EstadoCurso.INCOMPLETO }),
          ],
        }),
      );

      expect(resultado).toEqual([]);
    });

    it('en un horario aprobado avisa de un curso que dejó de cumplir sus horas', () => {
      const resultado = regla.evaluar(
        entrada({
          estado: EstadoHorario.PUBLICADO,
          avances: [
            avance({
              componenteId: 'mat',
              nombre: 'Matemática',
              horasRequeridas: 3,
              horasAsignadas: 2,
              estado: EstadoCurso.INCOMPLETO,
            }),
          ],
        }),
      );

      expect(resultado).toEqual([
        {
          codigo: CodigoAdvertencia.HORAS_MODIFICADAS,
          mensaje: 'Matemática requiere 3 h por semana y el horario tiene 2 h',
          componenteId: 'mat',
        },
      ]);
    });

    it('en un horario aprobado avisa de un curso que perdió sus horas definidas', () => {
      const resultado = regla.evaluar(
        entrada({
          estado: EstadoHorario.PUBLICADO,
          avances: [
            avance({
              componenteId: 'mat',
              nombre: 'Matemática',
              horasRequeridas: null,
              estado: EstadoCurso.SIN_HORAS_DEFINIDAS,
            }),
          ],
        }),
      );

      expect(resultado[0]?.mensaje).toBe('Matemática ya no tiene horas semanales definidas');
    });
  });

  describe('bloqueantes', () => {
    it('impiden aprobar los docentes no disponibles y los cursos fuera del grado, no las horas', () => {
      const todas = regla.evaluar(
        entrada({
          estado: EstadoHorario.PUBLICADO,
          asignaciones: [asignacion('mat', 'd1', 2), asignacion('arte', 'd1', 1)],
          avances: [
            avance({
              componenteId: 'mat',
              horasRequeridas: 3,
              horasAsignadas: 2,
              estado: EstadoCurso.INCOMPLETO,
            }),
          ],
          docentes: [{ ...DOCENTE_ACTIVO, disponible: false }],
        }),
      );

      expect(new Set(todas.map((a) => a.codigo))).toEqual(
        new Set([
          CodigoAdvertencia.DOCENTE_NO_DISPONIBLE,
          CodigoAdvertencia.CURSO_FUERA_DEL_GRADO,
          CodigoAdvertencia.HORAS_MODIFICADAS,
        ]),
      );
      expect(
        regla.bloqueantes(todas).every((a) => a.codigo !== CodigoAdvertencia.HORAS_MODIFICADAS),
      ).toBe(true);
      expect(regla.bloqueantes(todas).length).toBe(todas.length - 1);
    });
  });
});
