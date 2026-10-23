import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, estado_anio_escolar, estado_periodo } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { EntregableEntity } from '../dominio/entregable.entity.js';
import {
  DatosRegistroEntregable,
  DatosActualizacionEntregable,
  FiltroEntregable,
  estado_entregable,
} from '../dominio/entregable.types.js';
import {
  ResumenPonderacionEntity,
  ItemPonderacionEntregableEntity,
  ItemPonderacionSubEntregableEntity,
} from '../dominio/resumen-ponderacion.entity.js';
import { ReponderarEntregablesDto } from '../api/dto/reponderar-entregables.dto.js';
import { Rol } from '../../../../common/constants/roles.constants.js';

/**
 * @fileoverview Servicio de aplicación para la gestión integral de entregables académicos.
 * @author Claudia Chauca Polanco / Generación Dorada
 * @date 02/10/2026
 * @description Implementa las reglas de negocio, validaciones jerárquicas y persistencia para entregables académicos.
 */
interface SubEntregableNodo {
  id: string;
  titulo: string;
  peso_componente: Prisma.Decimal | number | null;
  other_entregable?: SubEntregableNodo[];
}

@Injectable()
export class EntregablesService {
  constructor(private readonly prisma: PrismaService) { }

  /**
   * Configuración de relaciones incluidas en consultas de entregable
   */
  private readonly includeRelations = {
    asignacion_curso: {
      include: {
        docente_componente: {
          include: {
            docente: { include: { persona: true } },
            componente_curricular: { include: { area_curricular: true } },
          },
        },
        horario: true,
      },
    },
    periodo_academico: true,
    competencia: true,
    entregable: true,
    other_entregable: {
      where: { fecha_eliminacion: null },
    },
  };

  /**
   * Verifica la existencia de las claves foráneas requeridas y asociadas
   */
  private async validateFKs(
    asignacionCursoId?: string,
    periodoAcademicoId?: string,
    competenciaId?: string | null,
    entregablePadreId?: string | null,
    currentId?: string,
  ): Promise<void> {
    if (asignacionCursoId) {
      const asignacion = await this.prisma.asignacion_curso.findUnique({
        where: { id: asignacionCursoId },
      });
      if (!asignacion) {
        throw new NotFoundException(
          `Asignación de curso con id '${asignacionCursoId}' no encontrada`,
        );
      }
    }

    if (periodoAcademicoId) {
      const periodo = await this.prisma.periodo_academico.findUnique({
        where: { id: periodoAcademicoId },
      });
      if (!periodo) {
        throw new NotFoundException(
          `Periodo académico con id '${periodoAcademicoId}' no encontrado`,
        );
      }
    }

    if (competenciaId) {
      const competencia = await this.prisma.competencia.findFirst({
        where: { id: competenciaId, fecha_eliminacion: null },
      });
      if (!competencia) {
        throw new NotFoundException(
          `Competencia con id '${competenciaId}' no encontrada o inactiva`,
        );
      }
    }

    if (entregablePadreId) {
      if (currentId && entregablePadreId === currentId) {
        throw new BadRequestException(
          'Un entregable no puede ser padre de sí mismo',
        );
      }
      const padre = await this.prisma.entregable.findFirst({
        where: { id: entregablePadreId, fecha_eliminacion: null },
      });
      if (!padre) {
        throw new NotFoundException(
          `Entregable padre con id '${entregablePadreId}' no encontrado o inactivo`,
        );
      }
      if (padre.estado !== estado_entregable.BORRADOR) {
        throw new ConflictException(
          'No se pueden agregar sub-entregables a un entregable que ya ha sido publicado o cerrado',
        );
      }
      // Detección de ciclos para evitar referencias circulares en el árbol
      if (currentId) {
        let ancestroId: string | null = padre.entregable_padre_id;
        while (ancestroId) {
          if (ancestroId === currentId) {
            throw new BadRequestException(
              'Referencia circular detectada: un entregable no puede tener como padre a uno de sus descendientes',
            );
          }
          const ancestro = await this.prisma.entregable.findUnique({
            where: { id: ancestroId },
            select: { entregable_padre_id: true },
          });
          ancestroId = ancestro?.entregable_padre_id ?? null;
        }
      }
      if (asignacionCursoId && padre.asignacion_curso_id !== asignacionCursoId) {
        throw new BadRequestException(
          'El entregable padre debe pertenecer a la misma asignación de curso',
        );
      }
      if (periodoAcademicoId && padre.periodo_academico_id !== periodoAcademicoId) {
        throw new BadRequestException(
          'El entregable padre debe pertenecer al mismo periodo académico',
        );
      }
    }
  }

  /**
   * Valida la restricción CHECK de peso_componente (0 a 100)
   */
  private validatePeso(peso: number): void {
    if (peso < 0 || peso > 100) {
      throw new BadRequestException(
        'El peso del componente debe estar comprendido entre 0 y 100',
      );
    }
  }

  /**
   * Valida que el docente autenticado sea el titular asignado al curso, salvo que posea rol directivo o administrativo
   * @param asignacionCursoId Identificador único (UUID) de la asignación de curso
   * @param cuentaUsuarioId Identificador de la cuenta de usuario en sesión (opcional)
   * @param roles Arreglo de roles asignados al usuario en sesión (opcional)
   * @throws {ForbiddenException} Si el docente no tiene asignado el curso o no cuenta con perfil docente
   */
  private async validarPropiedadDocente(
    asignacionCursoId: string,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<void> {
    if (!cuentaUsuarioId || !roles) {
      return;
    }

    if (roles.includes(Rol.DIRECTOR) || roles.includes(Rol.ADMINISTRADOR)) {
      return;
    }

    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      include: {
        persona: {
          include: {
            docente: true,
          },
        },
      },
    });

    const docente = cuenta?.persona?.docente;
    if (!docente) {
      throw new ForbiddenException(
        'No se encontró un perfil docente asociado a la cuenta de usuario para gestionar entregables',
      );
    }

    const asignacion = await this.prisma.asignacion_curso.findFirst({
      where: {
        id: asignacionCursoId,
        docente_componente: {
          docente_id: docente.id,
        },
      },
    });

    if (!asignacion) {
      throw new ForbiddenException(
        'No tiene permisos para modificar o gestionar entregables de un curso que no le ha sido asignado',
      );
    }
  }

  /**
   * Crea un nuevo entregable académico
   */
  async create(
    datos: DatosRegistroEntregable,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<EntregableEntity> {
    const asignacionCursoId =
      datos.asignacionCursoId !== undefined
        ? datos.asignacionCursoId
        : datos.asignacion_curso_id;
    const periodoAcademicoId =
      datos.periodoAcademicoId !== undefined
        ? datos.periodoAcademicoId
        : datos.periodo_academico_id;
    const competenciaId =
      datos.competenciaId !== undefined
        ? datos.competenciaId
        : datos.competencia_id;
    const entregablePadreId =
      datos.entregablePadreId !== undefined
        ? datos.entregablePadreId
        : datos.entregable_padre_id;
    const fechaLimite =
      datos.fechaLimite !== undefined
        ? datos.fechaLimite
        : datos.fecha_limite;
    const pesoComponente =
      datos.pesoComponente !== undefined
        ? datos.pesoComponente
        : datos.peso_componente;

    if (
      datos.estado !== undefined &&
      datos.estado !== estado_entregable.BORRADOR
    ) {
      throw new BadRequestException(
        'Un entregable nuevo solo puede crearse en estado BORRADOR',
      );
    }
    const estado = estado_entregable.BORRADOR;

    if (!asignacionCursoId) {
      throw new BadRequestException(
        'El ID de la asignación de curso es obligatorio',
      );
    }
    if (!periodoAcademicoId) {
      throw new BadRequestException(
        'El ID del periodo académico es obligatorio',
      );
    }
    if (!datos.titulo?.trim()) {
      throw new BadRequestException('El título del entregable es obligatorio');
    }
    if (!datos.descripcion?.trim()) {
      throw new BadRequestException(
        'La descripción del entregable es obligatoria',
      );
    }
    if (pesoComponente === undefined || pesoComponente === null) {
      throw new BadRequestException(
        'El peso del componente es obligatorio',
      );
    }

    await this.validarPropiedadDocente(
      asignacionCursoId,
      cuentaUsuarioId,
      roles,
    );

    this.validatePeso(pesoComponente);
    await this.validateFKs(
      asignacionCursoId,
      periodoAcademicoId,
      competenciaId,
      entregablePadreId,
    );

    const data: Prisma.entregableUncheckedCreateInput = {
      asignacion_curso_id: asignacionCursoId,
      periodo_academico_id: periodoAcademicoId,
      competencia_id: competenciaId,
      entregable_padre_id: entregablePadreId,
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion.trim(),
      fecha_limite: fechaLimite ? new Date(fechaLimite) : null,
      peso_componente: pesoComponente,
      estado,
    };

    const record = await this.prisma.entregable.create({
      data,
      include: this.includeRelations,
    });

    return EntregableEntity.fromPrisma(record);
  }

  /**
   * Obtiene la lista de entregables activos según filtros opcionales
   */
  async findAll(filtro?: FiltroEntregable): Promise<EntregableEntity[]> {
    const where: Prisma.entregableWhereInput = {
      fecha_eliminacion: null,
    };

    if (filtro?.asignacionCursoId) {
      where.asignacion_curso_id = filtro.asignacionCursoId;
    }
    if (filtro?.periodoAcademicoId) {
      where.periodo_academico_id = filtro.periodoAcademicoId;
    }
    if (filtro?.competenciaId) {
      where.competencia_id = filtro.competenciaId;
    }
    if (filtro?.soloPadres) {
      where.entregable_padre_id = null;
    } else if (filtro?.entregablePadreId) {
      where.entregable_padre_id = filtro.entregablePadreId;
    }
    if (filtro?.estado) {
      where.estado = filtro.estado;
    }
    if (filtro?.buscar?.trim()) {
      const term = filtro.buscar.trim();
      where.OR = [
        { titulo: { contains: term, mode: 'insensitive' } },
        { descripcion: { contains: term, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.entregable.findMany({
      where,
      include: this.includeRelations,
      orderBy: { fecha_limite: 'asc' },
    });

    return records.map((record) => EntregableEntity.fromPrisma(record));
  }

  /**
   * Obtiene el detalle de un entregable activo por su ID
   */
  async findOne(id: string): Promise<EntregableEntity> {
    const record = await this.prisma.entregable.findFirst({
      where: { id, fecha_eliminacion: null },
      include: this.includeRelations,
    });

    if (!record) {
      throw new NotFoundException(`Entregable con id '${id}' no encontrado`);
    }

    return EntregableEntity.fromPrisma(record);
  }

  /**
   * Obtiene los entregables correspondientes a una asignación de curso
   */
  async findByAsignacionCurso(
    asignacionCursoId: string,
  ): Promise<EntregableEntity[]> {
    return this.findAll({ asignacionCursoId });
  }

  /**
   * Valida que se cumplan todas las condiciones de publicación antes de pasar de BORRADOR a HABILITADO
   * @param id Identificador único del entregable a publicar
   * @param existing Datos actuales del entregable persistido
   */
  private async validarCondicionesPublicacion(
    id: string,
    existing: EntregableEntity,
  ): Promise<void> {
    if (existing.estado !== estado_entregable.BORRADOR) {
      throw new ConflictException(
        `Solo se pueden publicar entregables en estado BORRADOR (estado actual: ${existing.estado})`,
      );
    }

    // 1. Confirmar ausencia de hijos activos en el momento de escribir (en esta fase solo se publican hojas)
    const activeChildrenCount = await this.prisma.entregable.count({
      where: {
        entregable_padre_id: id,
        fecha_eliminacion: null,
      },
    });
    if (activeChildrenCount > 0) {
      throw new ConflictException(
        'No se puede publicar un entregable padre directamente. Solo se permite publicar entregables hoja',
      );
    }

    // 2. Comprobar periodo académico ABIERTO
    const periodo = await this.prisma.periodo_academico.findUnique({
      where: { id: existing.periodoAcademicoId },
      include: { anio_escolar: true },
    });
    if (!periodo) {
      throw new NotFoundException(
        `Periodo académico con id '${existing.periodoAcademicoId}' no encontrado`,
      );
    }
    if (periodo.estado !== estado_periodo.ABIERTO) {
      throw new ConflictException(
        'No se puede publicar el entregable porque el periodo académico está cerrado',
      );
    }

    // 3. Comprobar que el año escolar esté activo
    if (
      periodo.anio_escolar &&
      periodo.anio_escolar.activo !== estado_anio_escolar.ACTIVO
    ) {
      throw new ConflictException(
        'No se puede publicar el entregable porque el año escolar no está activo',
      );
    }

    // 4. Comprobar correspondencia de año escolar entre la asignación de curso y el periodo académico
    const asignacion = await this.prisma.asignacion_curso.findUnique({
      where: { id: existing.asignacionCursoId },
      include: {
        horario: {
          include: {
            seccion_grado_anio: true,
          },
        },
      },
    });
    if (!asignacion) {
      throw new NotFoundException(
        `Asignación de curso con id '${existing.asignacionCursoId}' no encontrada`,
      );
    }
    const anioAsignacionId =
      asignacion.horario?.seccion_grado_anio?.anio_escolar_id;
    if (
      anioAsignacionId &&
      anioAsignacionId !== periodo.anio_escolar_id
    ) {
      throw new ConflictException(
        'El periodo académico no corresponde al año escolar de la asignación del curso',
      );
    }
  }

  /**
   * Actualiza los datos de un entregable existente
   */
  async update(
    id: string,
    datos: DatosActualizacionEntregable,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<EntregableEntity> {
    const existing = await this.findOne(id);

    await this.validarPropiedadDocente(
      existing.asignacionCursoId,
      cuentaUsuarioId,
      roles,
    );

    // 1. Inmutabilidad de entregables CERRADOS
    if (existing.estado === estado_entregable.CERRADO) {
      if (datos.estado !== undefined && datos.estado !== estado_entregable.CERRADO) {
        throw new ConflictException(
          'Un entregable en estado CERRADO no puede cambiar de estado',
        );
      }
      throw new ConflictException(
        'No se pueden modificar los datos pedagógicos ni la estructura de un entregable cerrado',
      );
    }

    const asignacionCursoId =
      datos.asignacionCursoId !== undefined
        ? datos.asignacionCursoId
        : datos.asignacion_curso_id;
    const periodoAcademicoId =
      datos.periodoAcademicoId !== undefined
        ? datos.periodoAcademicoId
        : datos.periodo_academico_id;
    const competenciaId =
      datos.competenciaId !== undefined
        ? datos.competenciaId
        : datos.competencia_id;
    const entregablePadreId =
      datos.entregablePadreId !== undefined
        ? datos.entregablePadreId
        : datos.entregable_padre_id;
    const pesoComponente =
      datos.pesoComponente !== undefined
        ? datos.pesoComponente
        : datos.peso_componente;
    const fechaLimite =
      datos.fechaLimite !== undefined
        ? datos.fechaLimite
        : datos.fecha_limite;

    // 2. Inmutabilidad de entregables HABILITADOS (publicados)
    if (existing.estado === estado_entregable.HABILITADO) {
      if (datos.estado === estado_entregable.BORRADOR) {
        throw new ConflictException(
          'No se puede revertir un entregable publicado a estado BORRADOR',
        );
      }
      const camposPedagogicosYEstructura = [
        datos.titulo,
        datos.descripcion,
        fechaLimite,
        pesoComponente,
        competenciaId,
        entregablePadreId,
        asignacionCursoId,
        periodoAcademicoId,
      ];
      const intentaModificar = camposPedagogicosYEstructura.some(
        (campo) => campo !== undefined,
      );
      if (intentaModificar) {
        throw new ConflictException(
          'No se pueden modificar los datos pedagógicos ni la estructura de un entregable publicado',
        );
      }
    }

    // 3. Reglas de transición desde BORRADOR
    if (existing.estado === estado_entregable.BORRADOR) {
      if (datos.estado === estado_entregable.CERRADO) {
        throw new ConflictException(
          'Un entregable en estado BORRADOR no puede pasar directamente a CERRADO',
        );
      }
      if (datos.estado === estado_entregable.HABILITADO) {
        if (
          entregablePadreId !== undefined ||
          asignacionCursoId !== undefined ||
          periodoAcademicoId !== undefined
        ) {
          throw new ConflictException(
            'No se puede modificar la estructura del entregable durante la publicación',
          );
        }
        await this.validarCondicionesPublicacion(id, existing);
      }
    }

    if (asignacionCursoId && asignacionCursoId !== existing.asignacionCursoId) {
      await this.validarPropiedadDocente(
        asignacionCursoId,
        cuentaUsuarioId,
        roles,
      );
    }

    if (pesoComponente !== undefined && pesoComponente !== null) {
      this.validatePeso(pesoComponente);
    }

    await this.validateFKs(
      asignacionCursoId && asignacionCursoId !== existing.asignacionCursoId
        ? asignacionCursoId
        : undefined,
      periodoAcademicoId && periodoAcademicoId !== existing.periodoAcademicoId
        ? periodoAcademicoId
        : undefined,
      competenciaId && competenciaId !== existing.competenciaId
        ? competenciaId
        : undefined,
      entregablePadreId && entregablePadreId !== existing.entregablePadreId
        ? entregablePadreId
        : undefined,
      id,
    );

    const data: Prisma.entregableUpdateInput = {};

    if (asignacionCursoId) {
      data.asignacion_curso = { connect: { id: asignacionCursoId } };
    }
    if (periodoAcademicoId) {
      data.periodo_academico = { connect: { id: periodoAcademicoId } };
    }
    if (competenciaId !== undefined) {
      data.competencia = competenciaId
        ? { connect: { id: competenciaId } }
        : { disconnect: true };
    }
    if (entregablePadreId !== undefined) {
      data.entregable = entregablePadreId
        ? { connect: { id: entregablePadreId } }
        : { disconnect: true };
    }
    if (datos.titulo !== undefined) {
      if (!datos.titulo?.trim()) {
        throw new BadRequestException('El título del entregable no puede estar vacío');
      }
      data.titulo = datos.titulo.trim();
    }
    if (datos.descripcion !== undefined) {
      if (!datos.descripcion?.trim()) {
        throw new BadRequestException(
          'La descripción del entregable no puede estar vacía',
        );
      }
      data.descripcion = datos.descripcion.trim();
    }
    if (fechaLimite !== undefined) {
      data.fecha_limite = fechaLimite ? new Date(fechaLimite) : null;
    }
    if (pesoComponente !== undefined) {
      data.peso_componente = pesoComponente;
    }
    if (datos.estado !== undefined) {
      data.estado = datos.estado;
    }

    const updated = await this.prisma.entregable.update({
      where: { id },
      data,
      include: this.includeRelations,
    });

    return EntregableEntity.fromPrisma(updated);
  }

  /**
   * Realiza borrado lógico (soft delete) del entregable
   */
  async remove(
    id: string,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<EntregableEntity> {
    const existing = await this.findOne(id);

    await this.validarPropiedadDocente(
      existing.asignacionCursoId,
      cuentaUsuarioId,
      roles,
    );

    if (existing.estado !== estado_entregable.BORRADOR) {
      throw new ConflictException(
        `No se puede eliminar el entregable: solo se pueden eliminar entregables en estado BORRADOR (estado actual: ${existing.estado})`,
      );
    }

    const evidenciaCount = await this.prisma.evidencia.count({
      where: { entregable_id: id },
    });
    if (evidenciaCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el entregable: existen evidencias asociadas',
      );
    }

    const subEntregablesCount = await this.prisma.entregable.count({
      where: { entregable_padre_id: id, fecha_eliminacion: null },
    });
    if (subEntregablesCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el entregable: existen sub-entregables activos vinculados',
      );
    }

    const updated = await this.prisma.entregable.update({
      where: { id },
      data: {
        fecha_eliminacion: new Date(),
      },
      include: this.includeRelations,
    });

    return EntregableEntity.fromPrisma(updated);
  }

  /**
   * Repondera en lote y de forma atómica los pesos de un conjunto de entregables de un curso y periodo
   * @param dto DTO con asignación, periodo y lista de entregables con sus nuevos pesos
   * @param cuentaUsuarioId Identificador de la cuenta de usuario en sesión (opcional)
   * @param roles Arreglo de roles asignados al usuario en sesión (opcional)
   * @returns Resumen de ponderación y fórmula matemática actualizada
   * @throws {ForbiddenException} Si el docente no es titular del curso
   * @throws {BadRequestException} Si los entregables no pertenecen a la asignación o periodo especificados
   */
  async reponderar(
    dto: ReponderarEntregablesDto,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<ResumenPonderacionEntity> {
    await this.validarPropiedadDocente(
      dto.asignacionCursoId,
      cuentaUsuarioId,
      roles,
    );

    await this.validateFKs(dto.asignacionCursoId, dto.periodoAcademicoId);

    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException(
        'Debe proporcionar al menos un entregable para reponderar',
      );
    }

    for (const item of dto.items) {
      this.validatePeso(item.pesoComponente);
    }

    const entregableIds = dto.items.map((it) => it.id);
    const entregablesEncontrados = await this.prisma.entregable.findMany({
      where: {
        id: { in: entregableIds },
        fecha_eliminacion: null,
      },
    });

    if (entregablesEncontrados.length !== entregableIds.length) {
      const encontradosSet = new Set(entregablesEncontrados.map((e) => e.id));
      const noEncontrados = entregableIds.filter((id) => !encontradosSet.has(id));
      throw new BadRequestException(
        `Los siguientes entregables no existen o están eliminados: ${noEncontrados.join(', ')}`,
      );
    }

    for (const e of entregablesEncontrados) {
      if (e.asignacion_curso_id !== dto.asignacionCursoId) {
        throw new BadRequestException(
          `El entregable '${e.titulo}' (${e.id}) no pertenece a la asignación de curso especificada`,
        );
      }
      if (e.periodo_academico_id !== dto.periodoAcademicoId) {
        throw new BadRequestException(
          `El entregable '${e.titulo}' (${e.id}) no pertenece al periodo académico especificado`,
        );
      }
    }

    await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.entregable.update({
          where: { id: item.id },
          data: { peso_componente: item.pesoComponente },
        }),
      ),
    );

    return await this.getResumenPonderacion(
      dto.asignacionCursoId,
      dto.periodoAcademicoId,
    );
  }

  /**
   * Mapea recursivamente los sub-entregables hijos calculando su porcentaje interno y su impacto efectivo en el curso
   */
  private mapearSubEntregables(
    hijos: SubEntregableNodo[],
    porcentajePadreEnCurso: number,
  ): ItemPonderacionSubEntregableEntity[] {
    const totalPesoHijos = hijos.reduce(
      (acc, h) => acc + (h.peso_componente ? Number(h.peso_componente) : 0),
      0,
    );

    return hijos.map((hijo) => {
      const pesoHijo = hijo.peso_componente
        ? Number(hijo.peso_componente)
        : 0;
      const porcentajeEnPadre =
        totalPesoHijos > 0
          ? Number(((pesoHijo / totalPesoHijos) * 100).toFixed(2))
          : 0;
      const porcentajeEfectivoCurso = Number(
        ((porcentajePadreEnCurso * porcentajeEnPadre) / 100).toFixed(2),
      );

      const nietos = hijo.other_entregable ?? [];
      return {
        id: hijo.id,
        titulo: hijo.titulo,
        pesoComponente: pesoHijo,
        porcentajeEnPadre,
        porcentajeEfectivoCurso,
        subEntregables:
          nietos.length > 0
            ? this.mapearSubEntregables(nietos, porcentajeEfectivoCurso)
            : undefined,
      };
    });
  }

  /**
   * Genera el resumen de ponderaciones y la fórmula matemática para un curso y periodo
   * @param asignacionCursoId Identificador UUID de la asignación de curso
   * @param periodoAcademicoId Identificador UUID del periodo académico (bimestre)
   * @returns Entidad con la suma de pesos, porcentajes relativos y fórmula matemática
   */
  async getResumenPonderacion(
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<ResumenPonderacionEntity> {
    const entregablesPadre = await this.prisma.entregable.findMany({
      where: {
        asignacion_curso_id: asignacionCursoId,
        periodo_academico_id: periodoAcademicoId,
        entregable_padre_id: null,
        fecha_eliminacion: null,
      },
      include: {
        other_entregable: {
          where: { fecha_eliminacion: null },
          orderBy: { fecha_creacion: 'asc' },
          include: {
            other_entregable: {
              where: { fecha_eliminacion: null },
              orderBy: { fecha_creacion: 'asc' },
              include: {
                other_entregable: {
                  where: { fecha_eliminacion: null },
                  orderBy: { fecha_creacion: 'asc' },
                  include: {
                    other_entregable: {
                      where: { fecha_eliminacion: null },
                      orderBy: { fecha_creacion: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { fecha_creacion: 'asc' },
    });

    const totalPesoPadres = entregablesPadre.reduce(
      (acc, e) => acc + (e.peso_componente ? Number(e.peso_componente) : 0),
      0,
    );

    const terminosFormula: string[] = [];

    const items: ItemPonderacionEntregableEntity[] = entregablesPadre.map(
      (padre, index) => {
        const pesoPadre = padre.peso_componente
          ? Number(padre.peso_componente)
          : 0;
        const porcentajeRelativo =
          totalPesoPadres > 0
            ? Number(((pesoPadre / totalPesoPadres) * 100).toFixed(2))
            : 0;

        const identificador = `E${index + 1}`;
        terminosFormula.push(`${pesoPadre}*${identificador}`);

        const hijos = padre.other_entregable ?? [];
        const subItems = this.mapearSubEntregables(hijos, porcentajeRelativo);

        return {
          id: padre.id,
          titulo: padre.titulo,
          pesoComponente: pesoPadre,
          porcentajeRelativo,
          esPadre: true,
          subEntregables: subItems.length > 0 ? subItems : undefined,
        };
      },
    );

    let formulaTexto = 'Sin entregables registrados para este periodo';
    if (entregablesPadre.length > 0) {
      if (totalPesoPadres > 0) {
        formulaTexto = `Nota Final = (${terminosFormula.join(' + ')}) / ${totalPesoPadres}`;
      } else {
        formulaTexto = 'Nota Final: La suma de pesos de los entregables es 0';
      }
    }

    return new ResumenPonderacionEntity({
      asignacionCursoId,
      periodoAcademicoId,
      totalPesoPadres,
      cantidadEntregables: entregablesPadre.length,
      formulaTexto,
      entregables: items,
    });
  }
}
