import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DiaSemana } from '../dominio/modelo/dia-semana.js';
import { HorarioEntity } from '../dominio/modelo/horario.entity.js';
import { ConsultaDocentes } from '../dominio/puertos/consulta-docentes.js';
import { ConsultaEstructura } from '../dominio/puertos/consulta-estructura.js';
import { ConsultaJornada } from '../dominio/puertos/consulta-jornada.js';
import { ConsultaOcupacionDocente } from '../dominio/puertos/consulta-ocupacion-docente.js';
import { RepositorioHorario } from '../dominio/puertos/repositorio-horario.js';
import type { ClaseSolicitada } from '../dominio/tipos/horario.types.js';
import {
  ContextoHorarioService,
  MENSAJE_SIN_JORNADA,
  type ContextoEscritura,
} from './contexto-horario.service.js';
import { traducirErrorHorario } from './traducir-error-horario.js';
import { CodigoAdvertencia } from '../dominio/modelo/codigo-advertencia.js';

/**
 * @description Casos de uso para armar el horario de una sección: crear el borrador, colocar y
 * quitar clases y cambiar el docente de un curso. Cada operación guarda el horario completo.
 */
@Injectable()
export class ArmadoHorarioService {
  constructor(
    private readonly contexto: ContextoHorarioService,
    private readonly horarios: RepositorioHorario,
    private readonly jornadas: ConsultaJornada,
    private readonly estructura: ConsultaEstructura,
    private readonly docentes: ConsultaDocentes,
    private readonly ocupacion: ConsultaOcupacionDocente,
  ) {}

  /**
   * Crea el horario vacío, en borrador, de una sección. Exige que el año tenga jornada y no esté
   * cerrado, y que la sección no tenga ya un horario.
   */
  async crearBorrador(seccionId: string): Promise<HorarioEntity> {
    const seccion = await this.estructura.obtenerSeccion(seccionId);
    if (!seccion) {
      throw new NotFoundException(`La sección '${seccionId}' no existe`);
    }
    this.contexto.exigirAnioAbierto(seccion);

    if (!(await this.jornadas.obtenerPorAnio(seccion.anioEscolarId))) {
      throw new ConflictException(MENSAJE_SIN_JORNADA);
    }
    if (await this.horarios.buscarPorSeccion(seccionId)) {
      throw new ConflictException('La sección ya tiene un horario');
    }

    return this.horarios.crear(seccionId);
  }

  /**
   * Coloca una clase: un curso con su docente en franjas consecutivas de un día.
   */
  async colocarClase(seccionId: string, clase: ClaseSolicitada): Promise<ContextoEscritura> {
    const contexto = await this.contexto.cargarParaEscritura(seccionId);
    const { seccion, horario, jornada, cursos } = contexto;

    const curso = this.contexto.exigirCursoDelGrado(cursos, clase.componenteId);
    const [, ocupacionDocente] = await Promise.all([
      this.exigirDocenteHabilitado(clase.docenteId, clase.componenteId),
      this.ocupacion.deDocentes([clase.docenteId], seccion.anioEscolarId, seccionId),
    ]);

    try {
      horario.colocarClase(clase, {
        jornada,
        ocupacionDocente,
        horasSemanales: curso.horasSemanales,
      });
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
    return contexto;
  }

  /**
   * Libera las franjas de un día. Falla si alguna ya estaba vacía.
   */
  async quitarClase(
    seccionId: string,
    dia: DiaSemana,
    franjaIds: readonly string[],
  ): Promise<ContextoEscritura> {
    const contexto = await this.contexto.cargarParaEscritura(seccionId);
    const { horario } = contexto;

    try {
      horario.quitarClase(dia, franjaIds);
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
    return contexto;
  }

  /**
   * Cambia el docente de un curso en todos sus bloques.
   */
  async reasignarDocente(
    seccionId: string,
    componenteId: string,
    nuevoDocenteId: string,
  ): Promise<ContextoEscritura> {
    const contexto = await this.contexto.cargarParaEscritura(seccionId);
    const { seccion, horario } = contexto;

    const [, ocupacionDocente] = await Promise.all([
      this.exigirDocenteHabilitado(nuevoDocenteId, componenteId),
      this.ocupacion.deDocentes([nuevoDocenteId], seccion.anioEscolarId, seccionId),
    ]);

    try {
      horario.reasignarDocente(componenteId, nuevoDocenteId, ocupacionDocente);
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
    return contexto;
  }

  private async exigirDocenteHabilitado(docenteId: string, componenteId: string): Promise<void> {
    const habilitados = await this.docentes.habilitadosPara(componenteId);
    if (habilitados.some((docente) => docente.id === docenteId)) {
      return;
    }

    // Un docente desactivado deja de figurar entre los habilitados: se avisa el motivo real.
    const [docente] = await this.docentes.resumenes([docenteId]);
    if (docente && !docente.disponible) {
      throw new BadRequestException({
        message: 'El docente no se encuentra disponible; elija otro docente',
        codigo: CodigoAdvertencia.DOCENTE_NO_DISPONIBLE,
      });
    }
    throw new BadRequestException('El docente no está habilitado para dictar este curso');
  }
}
