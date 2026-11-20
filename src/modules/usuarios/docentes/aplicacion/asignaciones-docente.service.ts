import { Injectable, NotFoundException } from '@nestjs/common';
import { LoggerService } from '../../../../common/logger/logger.service.js';
import type { DocenteAsignacionEntity } from '../dominio/docente-asignacion.entity.js';
import type { FiltroAsignacionesDocente } from '../dominio/docente.types.js';
import { RepositorioCargaDocente } from '../dominio/puertos/repositorio-carga-docente.js';
import { RepositorioDocentes } from '../dominio/puertos/repositorio-docentes.js';

interface CacheEntry<T> {
  data: T;
  expiraEn: number;
}

const MENSAJE_SIN_PERFIL = 'No se encontró un perfil de docente asociado a la cuenta de usuario';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Carga lectiva de los docentes: los cursos que dictan, por docente o por la cuenta con sesión, con una
 * memoria de 60 segundos para no repetir la consulta.
 */
@Injectable()
export class AsignacionesDocenteService {
  private readonly asignacionesCache = new Map<string, CacheEntry<DocenteAsignacionEntity[]>>();
  private readonly asignacionDetalleCache = new Map<string, CacheEntry<DocenteAsignacionEntity>>();
  private readonly CACHE_TTL_MS = 60_000; // 60 segundos de caché en memoria para asignaciones

  constructor(
    private readonly carga: RepositorioCargaDocente,
    private readonly docentes: RepositorioDocentes,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Invalida la memoria caché de asignaciones docentes y sus detalles
   */
  invalidarCacheAsignaciones(): void {
    this.asignacionesCache.clear();
    this.asignacionDetalleCache.clear();
  }

  /**
   * Consulta la carga lectiva / asignación de cursos de un docente
   * @param id Identificador único del docente (UUID)
   * @param dto Filtros opcionales por año escolar y/o periodo académico
   * @returns Lista de cursos asignados al docente
   * @throws {NotFoundException} Si el docente no existe
   */
  async findAsignaciones(
    id: string,
    dto: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]> {
    const clave = `docente:${id}:${dto.anioEscolarId ?? ''}:${dto.periodoAcademicoId ?? ''}`;
    const enCache = this.asignacionesCache.get(clave);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    // Validar previamente que el docente exista
    if (!(await this.docentes.obtener(id))) {
      this.logger.warn(`Docente con ID '${id}' no fue encontrado`);
      throw new NotFoundException('Docente no encontrado');
    }

    return this.consultarYGuardar(clave, id, dto);
  }

  /**
   * Consulta las asignaciones de cursos del docente autenticado según su cuenta de usuario
   * @param cuentaUsuarioId Identificador único (UUID) de la cuenta de usuario en sesión
   * @param dto Filtros opcionales por año escolar y/o periodo académico
   * @returns Lista de asignaciones correspondientes al docente en sesión
   * @throws {NotFoundException} Si no existe perfil docente para la cuenta
   */
  async findMisAsignaciones(
    cuentaUsuarioId: string,
    dto: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]> {
    const anio = dto.anioEscolarId ?? '';
    const periodo = dto.periodoAcademicoId ?? '';
    const clave = `mis:${cuentaUsuarioId}:${anio}:${periodo}`;
    const enCache = this.asignacionesCache.get(clave);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    const docente = await this.docenteDeLaCuenta(cuentaUsuarioId);
    return this.consultarYGuardar(clave, docente.id, dto);
  }

  /**
   * Consulta el detalle de una asignación específica del docente en sesión
   * @param cuentaUsuarioId Identificador único (UUID) de la cuenta de usuario en sesión
   * @param asignacionId Identificador único (UUID) de la asignación de curso
   * @returns Entidad con el detalle de la asignación del docente
   * @throws {NotFoundException} Si no existe la cuenta, el perfil docente o la asignación
   */
  async findMiAsignacionPorId(
    cuentaUsuarioId: string,
    asignacionId: string,
  ): Promise<DocenteAsignacionEntity> {
    const clave = `detalle:${cuentaUsuarioId}:${asignacionId}`;
    const enCache = this.asignacionDetalleCache.get(clave);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    const docente = await this.docenteDeLaCuenta(cuentaUsuarioId);
    const resultado = await this.carga.asignacion(docente.id, asignacionId);
    if (!resultado) {
      throw new NotFoundException(
        `Asignación de curso con id '${asignacionId}' no encontrada o no pertenece al docente`,
      );
    }

    this.asignacionDetalleCache.set(clave, {
      data: resultado,
      expiraEn: Date.now() + this.CACHE_TTL_MS,
    });
    return resultado;
  }

  /** El perfil de docente de la cuenta con sesión, o 404 si la cuenta no tiene. */
  private async docenteDeLaCuenta(cuentaUsuarioId: string): Promise<{ id: string }> {
    const docente = await this.carga.docenteDeLaCuenta(cuentaUsuarioId);
    if (!docente) {
      throw new NotFoundException(MENSAJE_SIN_PERFIL);
    }
    return docente;
  }

  /** Consulta las asignaciones del docente y las deja en la memoria bajo la clave. */
  private async consultarYGuardar(
    clave: string,
    docenteId: string,
    dto: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]> {
    const asignaciones = await this.carga.asignaciones(docenteId, dto);
    this.logger.log(
      `Consulta de asignaciones para docente '${docenteId}': ${asignaciones.length} cursos encontrados`,
    );
    this.asignacionesCache.set(clave, {
      data: asignaciones,
      expiraEn: Date.now() + this.CACHE_TTL_MS,
    });
    return asignaciones;
  }
}
