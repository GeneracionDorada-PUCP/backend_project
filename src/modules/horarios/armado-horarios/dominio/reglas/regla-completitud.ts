import type { AsignacionCursoEntity } from '../modelo/asignacion-curso.entity.js';
import type { AvanceCurso, CursoDelGrado, ResultadoCompletitud } from '../tipos/horario.types.js';
import { EstadoCurso } from '../modelo/estado-curso.js';

/**
 * @description Decide si un horario está completo: cada curso del grado debe tener asignados
 * exactamente las horas pedagógicas semanales que le corresponden. Un curso sin horas definidas
 * impide completar el horario porque no se puede verificar.
 */
export class ReglaCompletitud {
  evaluar(
    asignaciones: readonly AsignacionCursoEntity[],
    cursos: readonly CursoDelGrado[],
  ): ResultadoCompletitud {
    const avances = cursos.map((curso) => this.evaluarCurso(curso, asignaciones));
    const completo =
      avances.length > 0 && avances.every((avance) => avance.estado === EstadoCurso.COMPLETO);
    return { completo, cursos: avances };
  }

  private evaluarCurso(
    curso: CursoDelGrado,
    asignaciones: readonly AsignacionCursoEntity[],
  ): AvanceCurso {
    const asignacion = asignaciones.find(
      (candidata) => candidata.componenteId === curso.componenteId,
    );
    const horasAsignadas = asignacion?.cantidadBloques ?? 0;

    return {
      componenteId: curso.componenteId,
      nombre: curso.nombre,
      horasRequeridas: curso.horasSemanales,
      horasAsignadas,
      docenteId: asignacion?.docenteFijo ?? null,
      estado: this.estadoDelCurso(curso.horasSemanales, horasAsignadas),
    };
  }

  private estadoDelCurso(horasRequeridas: number | null, horasAsignadas: number): EstadoCurso {
    if (horasRequeridas === null) {
      return EstadoCurso.SIN_HORAS_DEFINIDAS;
    }
    if (horasAsignadas === horasRequeridas) {
      return EstadoCurso.COMPLETO;
    }
    return horasAsignadas > horasRequeridas ? EstadoCurso.EXCEDIDO : EstadoCurso.INCOMPLETO;
  }
}
