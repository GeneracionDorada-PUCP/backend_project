import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LoggerService } from '../../../../common/logger/logger.service.js';
import { cambiosDePersona } from '../../personas/dominio/reglas/cambios-persona.js';
import type { DatosActualizacionDocente, FiltroDocente } from '../dominio/docente.types.js';
import type { DocenteEntity } from '../dominio/docente.entity.js';
import { RepositorioDocentes, type DocenteLeido } from '../dominio/puertos/repositorio-docentes.js';
import { AsignacionesDocenteService } from './asignaciones-docente.service.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Servicio de los docentes: consulta, y edición de sus datos personales, laborales y especialidades. Las
 * reglas viven aquí; la base de datos queda detrás de `RepositorioDocentes`.
 */
@Injectable()
export class DocentesService {
  constructor(
    private readonly repositorio: RepositorioDocentes,
    private readonly asignaciones: AsignacionesDocenteService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Obtiene la lista de docentes registrados, opcionalmente filtrados por estado de actividad; los
   * docentes dados de baja desde la gestión de roles (fecha_eliminacion) no figuran en el listado
   * @param filtro Criterios opcionales de filtrado (activo/inactivo)
   * @returns Lista de entidades DocenteEntity ordenadas alfabéticamente por apellidos
   */
  findAll(filtro?: FiltroDocente): Promise<DocenteEntity[]> {
    this.logger.log(`Consultando listado de docentes con filtros: ${JSON.stringify(filtro ?? {})}`);
    return this.repositorio.listar(filtro?.activo);
  }

  /**
   * Busca y obtiene la información detallada de un docente por su identificador UUID
   * @param id Identificador único del docente (UUID)
   * @returns Entidad DocenteEntity con todas sus relaciones
   * @throws {NotFoundException} Si el docente no es encontrado
   */
  async findOne(id: string): Promise<DocenteEntity> {
    return (await this.leer(id)).docente;
  }

  /** Lee el docente con su marca de baja o responde 404 si no existe. */
  private async leer(id: string): Promise<DocenteLeido> {
    const leido = await this.repositorio.obtener(id);
    if (!leido) {
      this.logger.warn(`Docente con ID '${id}' no fue encontrado`);
      throw new NotFoundException('Docente no encontrado');
    }
    return leido;
  }

  /**
   * Actualiza la información personal, laboral o especialidades de un docente existente
   * @param id Identificador único del docente (UUID)
   * @param dto Datos a actualizar en el docente
   * @returns Entidad DocenteEntity actualizada
   * @throws {NotFoundException} Si el docente o algún componente curricular no existe
   * @throws {ConflictException} Si el DNI o código docente colisiona con otro registro, o si el
   * docente fue dado de baja desde la gestión de roles (solo se reactiva dándole el rol Docente)
   */
  async update(id: string, dto: DatosActualizacionDocente): Promise<DocenteEntity> {
    const { docente: docenteActual, dadoDeBaja } = await this.leer(id);
    if (dadoDeBaja) {
      throw new ConflictException(
        'Este docente fue dado de baja. Reactívelo dándole el rol Docente desde la gestión de roles.',
      );
    }
    await this.validarCambios(docenteActual, dto);

    await this.repositorio.guardarCambios(id, docenteActual.persona.id, {
      persona: cambiosDePersona(dto),
      codigoDocente: dto.codigoDocente?.trim(),
      fechaIngreso: dto.fechaIngreso,
      activo: dto.activo,
      componentesCurricularesIds: dto.componentesCurricularesIds,
    });

    this.asignaciones.invalidarCacheAsignaciones();
    this.logger.log(`Docente con ID '${id}' actualizado exitosamente`);
    return this.findOne(id);
  }

  /** Rechaza un código o un DNI nuevos que ya existen y especialidades que no existen o no están vigentes. */
  private async validarCambios(
    actual: DocenteEntity,
    dto: DatosActualizacionDocente,
  ): Promise<void> {
    const nuevoCodigo = dto.codigoDocente;
    if (
      nuevoCodigo &&
      nuevoCodigo !== actual.codigoDocente &&
      (await this.repositorio.codigoEnUso(nuevoCodigo))
    ) {
      throw new ConflictException(`Ya existe un docente registrado con el código '${nuevoCodigo}'`);
    }

    if (dto.dni && dto.dni !== actual.persona.dni && (await this.repositorio.dniEnUso(dto.dni))) {
      throw new ConflictException(`Ya existe una persona registrada con el DNI '${dto.dni}'`);
    }

    if (dto.componentesCurricularesIds) {
      await this.validarComponentesCurriculares(dto.componentesCurricularesIds);
    }
  }

  /**
   * Valida la existencia y vigencia de una lista de componentes curriculares
   * @throws {NotFoundException} Si uno o más identificadores no existen en la base de datos
   * @throws {BadRequestException} Si uno o más componentes pertenecen a áreas curriculares no vigentes
   */
  private async validarComponentesCurriculares(componentesIds: string[]): Promise<void> {
    if (componentesIds.length === 0) {
      return;
    }
    const componentes = await this.repositorio.componentesPorIds(componentesIds);

    const encontradosIds = new Set(componentes.map((comp) => comp.id));
    const faltantes = componentesIds.filter((id) => !encontradosIds.has(id));
    if (faltantes.length > 0) {
      throw new NotFoundException(
        `Los siguientes componentes curriculares (especialidades) no existen: ${faltantes.join(', ')}`,
      );
    }

    const noVigentes = componentes.filter((comp) => comp.areaNoVigente);
    if (noVigentes.length > 0) {
      const idsNoVigentes = noVigentes.map((c) => c.id).join(', ');
      throw new BadRequestException(
        `Los siguientes componentes curriculares pertenecen a áreas curriculares no vigentes: ${idsNoVigentes}`,
      );
    }
  }
}
