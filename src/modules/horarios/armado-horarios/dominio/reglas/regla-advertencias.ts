import type { AsignacionCursoEntity } from '../modelo/asignacion-curso.entity.js';
import { EstadoHorario } from '../modelo/estado-horario.js';
import type { DocenteResumen } from '../tipos/consultas.types.js';
import type { Advertencia, AvanceCurso } from '../tipos/horario.types.js';

/** Datos que la regla compara contra lo armado en el horario. */
export interface EntradaAdvertencias {
  estado: EstadoHorario;
  asignaciones: readonly AsignacionCursoEntity[];
  /** Avance de cada curso que hoy corresponde al grado, con sus horas actuales. */
  avances: readonly AvanceCurso[];
  /** Docentes de las asignaciones, con su disponibilidad actual. */
  docentes: readonly DocenteResumen[];
  /** Nombres de cursos que ya no son del grado, para poder nombrarlos en el aviso. */
  nombresCursosFueraDelGrado: ReadonlyMap<string, string>;
}

/**
 * @description Detecta los cambios de configuración que dejan desactualizado un horario ya armado:
 * docentes que dejaron de estar disponibles, cursos que se quitaron del grado y horas semanales
 * que cambiaron. Solo se revisan las asignaciones que tienen clases colocadas.
 */
export class ReglaAdvertencias {
  evaluar(entrada: EntradaAdvertencias): Advertencia[] {
    return [
      ...this.docentesNoDisponibles(entrada),
      ...this.cursosFueraDelGrado(entrada),
      ...this.horasModificadas(entrada),
    ];
  }

  /**
   * Advertencias que impiden aprobar: el horario no se puede publicar con un docente que ya no
   * está disponible ni con clases de un curso que ya no corresponde al grado. Las horas
   * modificadas ya las cubre la regla de completitud.
   */
  bloqueantes(advertencias: readonly Advertencia[]): Advertencia[] {
    return advertencias.filter(
      (advertencia) =>
        advertencia.codigo === 'DOCENTE_NO_DISPONIBLE' ||
        advertencia.codigo === 'CURSO_FUERA_DEL_GRADO',
    );
  }

  private docentesNoDisponibles(entrada: EntradaAdvertencias): Advertencia[] {
    return this.conClases(entrada)
      .filter((asignacion) => {
        const docente = entrada.docentes.find((d) => d.id === asignacion.docenteId);
        return docente === undefined || !docente.disponible;
      })
      .map((asignacion) => {
        const docente = entrada.docentes.find((d) => d.id === asignacion.docenteId);
        const curso = this.nombreDelCurso(entrada, asignacion.componenteId);
        return {
          codigo: 'DOCENTE_NO_DISPONIBLE' as const,
          mensaje: `${docente?.nombre ?? 'El docente'} ya no se encuentra disponible; cambie el docente de ${curso}`,
          componenteId: asignacion.componenteId,
          docenteId: asignacion.docenteId,
        };
      });
  }

  private cursosFueraDelGrado(entrada: EntradaAdvertencias): Advertencia[] {
    return this.conClases(entrada)
      .filter(
        (asignacion) => !entrada.avances.some((a) => a.componenteId === asignacion.componenteId),
      )
      .map((asignacion) => ({
        codigo: 'CURSO_FUERA_DEL_GRADO' as const,
        mensaje: `${this.nombreDelCurso(entrada, asignacion.componenteId)} ya no corresponde a este grado; libere sus clases`,
        componenteId: asignacion.componenteId,
      }));
  }

  /**
   * Un curso con más horas de las que ahora exige solo puede ocurrir si se redujeron sus horas.
   * En un horario aprobado, cualquier curso que ya no cumpla sus horas indica que cambió la
   * configuración después de aprobarlo.
   */
  private horasModificadas(entrada: EntradaAdvertencias): Advertencia[] {
    const aprobado = entrada.estado === EstadoHorario.PUBLICADO;

    return entrada.avances.flatMap((avance): Advertencia[] => {
      const requeridas = avance.horasRequeridas;
      const asignadas = avance.horasAsignadas;

      if (avance.estado === 'EXCEDIDO' || (aprobado && avance.estado === 'INCOMPLETO')) {
        return [
          {
            codigo: 'HORAS_MODIFICADAS',
            mensaje: `${avance.nombre} requiere ${requeridas} h por semana y el horario tiene ${asignadas} h`,
            componenteId: avance.componenteId,
          },
        ];
      }
      if (aprobado && avance.estado === 'SIN_HORAS_DEFINIDAS') {
        return [
          {
            codigo: 'HORAS_MODIFICADAS',
            mensaje: `${avance.nombre} ya no tiene horas semanales definidas`,
            componenteId: avance.componenteId,
          },
        ];
      }
      return [];
    });
  }

  private conClases(entrada: EntradaAdvertencias): AsignacionCursoEntity[] {
    return entrada.asignaciones.filter((asignacion) => asignacion.cantidadBloques > 0);
  }

  private nombreDelCurso(entrada: EntradaAdvertencias, componenteId: string): string {
    return (
      entrada.avances.find((avance) => avance.componenteId === componenteId)?.nombre ??
      entrada.nombresCursosFueraDelGrado.get(componenteId) ??
      'el curso'
    );
  }
}
