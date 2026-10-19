import { Injectable } from '@nestjs/common';
import type { HorarioEntity } from '../dominio/modelo/horario.entity.js';
import { ConsultaDocentes } from '../dominio/puertos/consulta-docentes.js';
import { ConsultaEstructura } from '../dominio/puertos/consulta-estructura.js';
import { ReglaAdvertencias } from '../dominio/reglas/regla-advertencias.js';
import type { DocenteResumen } from '../dominio/tipos/consultas.types.js';
import type { Advertencia, CursoDelGrado } from '../dominio/tipos/horario.types.js';

/**
 * @description Reúne los datos externos que necesita la regla de advertencias (disponibilidad de
 * los docentes y nombres de cursos que dejaron el grado) y la aplica a un horario.
 */
@Injectable()
export class AdvertenciasHorarioService {
  private readonly regla = new ReglaAdvertencias();

  constructor(
    private readonly docentes: ConsultaDocentes,
    private readonly estructura: ConsultaEstructura,
  ) {}

  /**
   * Evalúa el horario frente a la configuración actual. Si quien llama ya cargó los docentes del
   * horario, puede pasarlos para no consultarlos otra vez.
   */
  async evaluar(
    horario: HorarioEntity,
    cursos: readonly CursoDelGrado[],
    docentesYaCargados?: readonly DocenteResumen[],
  ): Promise<Advertencia[]> {
    const conClases = horario.asignaciones.filter((asignacion) => asignacion.cantidadBloques > 0);

    const docentes =
      docentesYaCargados ??
      (await this.docentes.resumenes([...new Set(conClases.map((a) => a.docenteId))]));

    const idsDelGrado = new Set(cursos.map((curso) => curso.componenteId));
    const idsFuera = conClases
      .map((asignacion) => asignacion.componenteId)
      .filter((componenteId) => !idsDelGrado.has(componenteId));
    const nombresCursosFueraDelGrado =
      idsFuera.length > 0 ? await this.estructura.nombresDeCursos(idsFuera) : new Map();

    return this.regla.evaluar({
      estado: horario.estado,
      asignaciones: horario.asignaciones,
      avances: horario.evaluarCompletitud(cursos).cursos,
      docentes,
      nombresCursosFueraDelGrado,
    });
  }

  /** Las advertencias que impiden aprobar el horario. */
  bloqueantes(advertencias: readonly Advertencia[]): Advertencia[] {
    return this.regla.bloqueantes(advertencias);
  }
}
