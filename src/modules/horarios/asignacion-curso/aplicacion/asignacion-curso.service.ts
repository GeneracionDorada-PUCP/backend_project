import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { AsignacionCursoEntity } from '../dominio/asignacion-curso.entity.js';
import {
  DatosRegistroAsignacionCurso,
  DatosActualizacionAsignacionCurso,
  FiltroAsignacionCurso,
} from '../dominio/asignacion-curso.types.js';

@Injectable()
export class AsignacionCursoService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Configuración común de inclusión relacional a través de docente_componente y horario
   */
  private readonly includeRelations = {
    docente_componente: {
      include: {
        docente: {
          include: { persona: true },
        },
        componente_curricular: {
          include: { area_curricular: true },
        },
      },
    },
    horario: true,
  };

  /**
   * Verifica la existencia de las claves foráneas requeridas
   */
  private async ensureFKsExist(
    horarioId?: string,
    docenteId?: string,
    componenteCurricularId?: string,
  ): Promise<void> {
    if (horarioId) {
      const horario = await this.prisma.horario.findUnique({
        where: { id: horarioId },
      });
      if (!horario) {
        throw new NotFoundException(`Horario con id '${horarioId}' no existe`);
      }
    }

    if (docenteId && componenteCurricularId) {
      const docenteComponente =
        await this.prisma.docente_componente.findUnique({
          where: {
            docente_id_componente_curricular_id: {
              docente_id: docenteId,
              componente_curricular_id: componenteCurricularId,
            },
          },
        });
      if (!docenteComponente) {
        throw new BadRequestException(
          `La relación docente ('${docenteId}') ↔ componente curricular ('${componenteCurricularId}') no existe en docente_componente`,
        );
      }
    }
  }

  /**
   * Registra una nueva asignación de curso
   */
  async create(
    datos: DatosRegistroAsignacionCurso,
  ): Promise<AsignacionCursoEntity> {
    const horarioId = datos.horarioId ?? datos.horario_id;
    const docenteId = datos.docenteId ?? datos.docente_id;
    const componenteCurricularId =
      datos.componenteCurricularId ?? datos.componente_curricular_id;

    if (!horarioId) {
      throw new BadRequestException('El ID del horario es obligatorio');
    }
    if (!docenteId) {
      throw new BadRequestException('El ID del docente es obligatorio');
    }
    if (!componenteCurricularId) {
      throw new BadRequestException(
        'El ID del componente curricular es obligatorio',
      );
    }

    await this.ensureFKsExist(horarioId, docenteId, componenteCurricularId);

    try {
      const record = await this.prisma.asignacion_curso.create({
        data: {
          horario_id: horarioId,
          docente_id: docenteId,
          componente_curricular_id: componenteCurricularId,
        },
        include: this.includeRelations,
      });

      return AsignacionCursoEntity.fromPrisma(record);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'El componente curricular ya se encuentra asignado a este horario',
        );
      }
      throw err;
    }
  }

  /**
   * Lista asignaciones de curso con filtros opcionales
   */
  async findAll(
    filtro?: FiltroAsignacionCurso,
  ): Promise<AsignacionCursoEntity[]> {
    const where: Prisma.asignacion_cursoWhereInput = {};

    if (filtro?.horarioId) {
      where.horario_id = filtro.horarioId;
    }
    if (filtro?.docenteId) {
      where.docente_id = filtro.docenteId;
    }
    if (filtro?.componenteCurricularId) {
      where.componente_curricular_id = filtro.componenteCurricularId;
    }

    const records = await this.prisma.asignacion_curso.findMany({
      where,
      include: this.includeRelations,
    });

    return records.map((record) => AsignacionCursoEntity.fromPrisma(record));
  }

  /**
   * Obtiene una asignación de curso por su ID
   */
  async findOne(id: string): Promise<AsignacionCursoEntity> {
    const record = await this.prisma.asignacion_curso.findUnique({
      where: { id },
      include: this.includeRelations,
    });

    if (!record) {
      throw new NotFoundException(
        `Asignación de curso con id '${id}' no encontrada`,
      );
    }

    return AsignacionCursoEntity.fromPrisma(record);
  }

  /**
   * Lista asignaciones correspondientes a un docente
   */
  async findByDocente(docenteId: string): Promise<AsignacionCursoEntity[]> {
    const records = await this.prisma.asignacion_curso.findMany({
      where: { docente_id: docenteId },
      include: this.includeRelations,
    });

    return records.map((record) => AsignacionCursoEntity.fromPrisma(record));
  }

  /**
   * Lista asignaciones correspondientes a un componente curricular
   */
  async findByComponente(
    componenteId: string,
  ): Promise<AsignacionCursoEntity[]> {
    const records = await this.prisma.asignacion_curso.findMany({
      where: { componente_curricular_id: componenteId },
      include: this.includeRelations,
    });

    return records.map((record) => AsignacionCursoEntity.fromPrisma(record));
  }

  /**
   * Lista asignaciones correspondientes a un horario
   */
  async findByHorario(horarioId: string): Promise<AsignacionCursoEntity[]> {
    const records = await this.prisma.asignacion_curso.findMany({
      where: { horario_id: horarioId },
      include: this.includeRelations,
    });

    return records.map((record) => AsignacionCursoEntity.fromPrisma(record));
  }

  /**
   * Actualiza una asignación de curso
   */
  async update(
    id: string,
    datos: DatosActualizacionAsignacionCurso,
  ): Promise<AsignacionCursoEntity> {
    const existing = await this.findOne(id);

    const horarioId =
      datos.horarioId ?? datos.horario_id ?? existing.horarioId;
    const docenteId =
      datos.docenteId ?? datos.docente_id ?? existing.docenteId;
    const componenteCurricularId =
      datos.componenteCurricularId ??
      datos.componente_curricular_id ??
      existing.componenteCurricularId;

    await this.ensureFKsExist(
      horarioId !== existing.horarioId ? horarioId : undefined,
      docenteId,
      componenteCurricularId,
    );

    try {
      const record = await this.prisma.asignacion_curso.update({
        where: { id },
        data: {
          horario_id: horarioId,
          docente_id: docenteId,
          componente_curricular_id: componenteCurricularId,
        },
        include: this.includeRelations,
      });

      return AsignacionCursoEntity.fromPrisma(record);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'El componente curricular ya se encuentra asignado a este horario',
        );
      }
      throw err;
    }
  }

  /**
   * Elimina una asignación de curso verificando que no existan dependencias
   */
  async remove(id: string): Promise<AsignacionCursoEntity> {
    const existing = await this.findOne(id);

    const bloque = await this.prisma.bloque_horario.findFirst({
      where: { asignacion_curso_id: id },
    });
    if (bloque) {
      throw new ConflictException(
        'No se puede eliminar la asignación porque existen bloques de horario asociados',
      );
    }

    const entregable = await this.prisma.entregable.findFirst({
      where: { asignacion_curso_id: id },
    });
    if (entregable) {
      throw new ConflictException(
        'No se puede eliminar la asignación porque existen entregables asociados',
      );
    }

    await this.prisma.asignacion_curso.delete({ where: { id } });

    return existing;
  }
}
