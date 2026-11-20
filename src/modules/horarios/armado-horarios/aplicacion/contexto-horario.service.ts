import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HorarioEntity } from '../dominio/modelo/horario.entity.js';
import { Jornada } from '../dominio/modelo/jornada.js';
import { ConsultaEstructura } from '../dominio/puertos/consulta-estructura.js';
import { ConsultaJornada } from '../dominio/puertos/consulta-jornada.js';
import { RepositorioHorario } from '../dominio/puertos/repositorio-horario.js';
import type { SeccionResumen } from '../dominio/tipos/consultas.types.js';
import type { CursoDelGrado } from '../dominio/tipos/horario.types.js';
import { EstadoAnioEscolar } from '../dominio/modelo/estado-anio-escolar.js';

/** Mensaje cuando el año no tiene jornada: quien arma los horarios no puede configurarla. */
export const MENSAJE_SIN_JORNADA =
  'El año escolar aún no tiene la jornada configurada. Pida al Director que la configure.';

export interface ContextoHorario {
  seccion: SeccionResumen;
  horario: HorarioEntity | null;
  jornada: Jornada;
  cursos: CursoDelGrado[];
}

export interface ContextoEscritura extends ContextoHorario {
  horario: HorarioEntity;
}

/**
 * @description Reúne los datos que casi todos los casos de uso necesitan: la sección, su horario,
 * la jornada del año y los cursos del grado. Valida que existan y que el año admita cambios.
 */
@Injectable()
export class ContextoHorarioService {
  constructor(
    private readonly horarios: RepositorioHorario,
    private readonly jornadas: ConsultaJornada,
    private readonly estructura: ConsultaEstructura,
  ) {}

  /**
   * Carga el contexto para consultar. El horario puede no existir todavía.
   */
  async cargar(seccionId: string): Promise<ContextoHorario> {
    const seccion = await this.estructura.obtenerSeccion(seccionId);
    if (!seccion) {
      throw new NotFoundException(`La sección '${seccionId}' no existe`);
    }

    // Con la sección ya leída, la jornada, el horario y los cursos no dependen entre sí: se piden a la vez.
    const [jornada, horario, cursos] = await Promise.all([
      this.jornadas.obtenerPorAnio(seccion.anioEscolarId),
      this.horarios.buscarPorSeccion(seccionId),
      this.estructura.cursosDelGrado(seccion.gradoId, seccion.anioEscolarId),
    ]);
    if (!jornada) {
      throw new ConflictException(MENSAJE_SIN_JORNADA);
    }

    return { seccion, horario, jornada, cursos };
  }

  /**
   * Carga el contexto para modificar: el año no debe estar cerrado y el horario debe existir.
   */
  async cargarParaEscritura(seccionId: string): Promise<ContextoEscritura> {
    const contexto = await this.cargar(seccionId);
    this.exigirAnioAbierto(contexto.seccion);

    if (!contexto.horario) {
      throw new NotFoundException('La sección aún no tiene horario; créelo primero');
    }
    return { ...contexto, horario: contexto.horario };
  }

  /**
   * Devuelve el curso indicado si corresponde al grado de la sección; si no, rechaza la operación.
   */
  exigirCursoDelGrado(cursos: readonly CursoDelGrado[], componenteId: string): CursoDelGrado {
    const curso = cursos.find((candidato) => candidato.componenteId === componenteId);
    if (!curso) {
      throw new BadRequestException('El curso no corresponde al grado de la sección');
    }
    return curso;
  }

  exigirAnioAbierto(seccion: SeccionResumen): void {
    if (seccion.estadoAnio === EstadoAnioEscolar.CERRADO) {
      throw new ConflictException('El año escolar está cerrado y no admite cambios');
    }
  }
}
