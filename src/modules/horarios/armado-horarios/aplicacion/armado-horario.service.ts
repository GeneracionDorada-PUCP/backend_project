import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DiaSemana } from '../dominio/modelo/dia-semana.js';
import { HorarioEntity } from '../dominio/modelo/horario.entity.js';
import { ConsultaDocentes } from '../dominio/puertos/consulta-docentes.js';
import { ConsultaEspacios } from '../dominio/puertos/consulta-espacios.js';
import { ConsultaEstructura } from '../dominio/puertos/consulta-estructura.js';
import { ConsultaJornada } from '../dominio/puertos/consulta-jornada.js';
import { ConsultaOcupacionDocente } from '../dominio/puertos/consulta-ocupacion-docente.js';
import { ConsultaOcupacionEspacio } from '../dominio/puertos/consulta-ocupacion-espacio.js';
import { RepositorioHorario } from '../dominio/puertos/repositorio-horario.js';
import type { SeccionResumen } from '../dominio/tipos/consultas.types.js';
import type { ClaseSolicitada, OcupacionEspacio } from '../dominio/tipos/horario.types.js';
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
    private readonly espacios: ConsultaEspacios,
    private readonly ocupacionEspacio: ConsultaOcupacionEspacio,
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
    const aulaBaseId = seccion.aulaBase?.id ?? null;
    const [, ocupacionDocente, ocupacionEspacio] = await Promise.all([
      this.exigirDocenteHabilitado(clase.docenteId, clase.componenteId),
      this.ocupacion.deDocentes([clase.docenteId], seccion.anioEscolarId, seccionId),
      this.ocupacionDelEspacio(seccion, clase.espacioId ?? aulaBaseId),
      this.exigirEspacioUsable(seccion, clase.espacioId),
    ]);

    try {
      horario.colocarClase(clase, {
        jornada,
        ocupacionDocente,
        horasSemanales: curso.horasSemanales,
        ocupacionEspacio,
        aulaBaseId,
      });
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
    return contexto;
  }

  /**
   * Cambia el espacio propio de las franjas de una clase; con `null` la clase vuelve a usar el aula
   * base de la sección. Solo se edita un horario en borrador.
   */
  async cambiarEspacioClase(
    seccionId: string,
    dia: DiaSemana,
    franjaIds: readonly string[],
    espacioId: string | null,
  ): Promise<ContextoEscritura> {
    const contexto = await this.contexto.cargarParaEscritura(seccionId);
    const { seccion, horario } = contexto;
    const aulaBaseId = seccion.aulaBase?.id ?? null;

    const [, ocupacionEspacio] = await Promise.all([
      this.exigirEspacioUsable(seccion, espacioId),
      this.ocupacionDelEspacio(seccion, espacioId ?? aulaBaseId),
    ]);

    try {
      horario.cambiarEspacio(dia, franjaIds, espacioId, ocupacionEspacio, aulaBaseId);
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

  /** Lo que otras secciones ocupan de los espacios; sin espacio efectivo no hay nada que consultar. */
  private async ocupacionDelEspacio(
    seccion: SeccionResumen,
    espacioEfectivoId: string | null,
  ): Promise<OcupacionEspacio[]> {
    if (espacioEfectivoId === null) {
      return [];
    }
    return this.ocupacionEspacio.delAnio(seccion.anioEscolarId, seccion.id);
  }

  /** El espacio propio de una clase debe existir, estar activo y alcanzar para el aforo de la sección. */
  private async exigirEspacioUsable(
    seccion: SeccionResumen,
    espacioId: string | null | undefined,
  ): Promise<void> {
    if (!espacioId) {
      return;
    }
    const espacio = await this.espacios.obtener(espacioId);
    if (!espacio) {
      throw new BadRequestException({
        message: 'El espacio no existe',
        codigo: 'ESPACIO_NO_ENCONTRADO',
      });
    }
    if (!espacio.activo) {
      throw new BadRequestException({
        message: `El espacio '${espacio.nombre}' está inactivo; elija otro`,
        codigo: 'ESPACIO_INACTIVO',
      });
    }
    if (espacio.capacidad < seccion.aforo) {
      throw new BadRequestException({
        message: `El espacio '${espacio.nombre}' tiene capacidad para ${espacio.capacidad} y la sección tiene un aforo de ${seccion.aforo}`,
        codigo: 'ESPACIO_CAPACIDAD_INSUFICIENTE',
      });
    }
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
