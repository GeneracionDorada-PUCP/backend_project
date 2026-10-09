import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { DocenteComponenteEntity } from '../dominio/docente-componente.entity.js';
import {
  DatosRegistroDocenteComponente,
  DatosActualizacionDocenteComponente,
  FiltroDocenteComponente,
} from '../dominio/docente-componente.types.js';

@Injectable()
export class DocenteComponenteService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica la existencia de docente y componente curricular
   */
  private async ensureExists(
    docenteId: string,
    componenteId: string,
  ): Promise<void> {
    const [docente, componente] = await Promise.all([
      this.prisma.docente.findUnique({
        where: { id: docenteId },
      }),
      this.prisma.componente_curricular.findUnique({
        where: { id: componenteId },
      }),
    ]);

    if (!docente) {
      throw new NotFoundException(`Docente con id '${docenteId}' no existe`);
    }
    if (!componente) {
      throw new NotFoundException(
        `Componente curricular con id '${componenteId}' no existe`,
      );
    }
  }

  /**
   * Registra una nueva asociación entre un docente y un componente curricular
   */
  async create(
    datos: DatosRegistroDocenteComponente,
  ): Promise<DocenteComponenteEntity> {
    const docenteId = datos.docenteId ?? datos.docente_id;
    const componenteId =
      datos.componenteCurricularId ?? datos.componente_curricular_id;

    if (!docenteId) {
      throw new BadRequestException('El ID del docente es obligatorio');
    }
    if (!componenteId) {
      throw new BadRequestException(
        'El ID del componente curricular es obligatorio',
      );
    }

    await this.ensureExists(docenteId, componenteId);

    try {
      const record = await this.prisma.docente_componente.create({
        data: {
          docente_id: docenteId,
          componente_curricular_id: componenteId,
        },
        include: {
          docente: {
            include: { persona: true },
          },
          componente_curricular: {
            include: { area_curricular: true },
          },
        },
      });

      return DocenteComponenteEntity.fromPrisma(record);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'La relación docente ↔ componente curricular ya está registrada',
        );
      }
      throw err;
    }
  }

  /**
   * Obtiene la lista completa de asociaciones docente-componente
   */
  async findAll(
    filtro?: FiltroDocenteComponente,
  ): Promise<DocenteComponenteEntity[]> {
    const where: Prisma.docente_componenteWhereInput = {};

    if (filtro?.docenteId) {
      where.docente_id = filtro.docenteId;
    }
    if (filtro?.componenteCurricularId) {
      where.componente_curricular_id = filtro.componenteCurricularId;
    }

    const records = await this.prisma.docente_componente.findMany({
      where,
      include: {
        docente: {
          include: { persona: true },
        },
        componente_curricular: {
          include: { area_curricular: true },
        },
      },
    });

    return records.map((record) =>
      DocenteComponenteEntity.fromPrisma(record),
    );
  }

  /**
   * Obtiene una asociación por su clave primaria compuesta
   */
  async findOne(
    docenteId: string,
    componenteId: string,
  ): Promise<DocenteComponenteEntity> {
    const record = await this.prisma.docente_componente.findUnique({
      where: {
        docente_id_componente_curricular_id: {
          docente_id: docenteId,
          componente_curricular_id: componenteId,
        },
      },
      include: {
        docente: {
          include: { persona: true },
        },
        componente_curricular: {
          include: { area_curricular: true },
        },
      },
    });

    if (!record) {
      throw new NotFoundException(
        `Relación docente (${docenteId}) ↔ componente (${componenteId}) no encontrada`,
      );
    }

    return DocenteComponenteEntity.fromPrisma(record);
  }

  /**
   * Obtiene los componentes asignados a un docente
   */
  async findByDocente(docenteId: string): Promise<DocenteComponenteEntity[]> {
    const records = await this.prisma.docente_componente.findMany({
      where: { docente_id: docenteId },
      include: {
        docente: {
          include: { persona: true },
        },
        componente_curricular: {
          include: { area_curricular: true },
        },
      },
    });

    return records.map((record) =>
      DocenteComponenteEntity.fromPrisma(record),
    );
  }

  /**
   * Obtiene los docentes asignados a un componente curricular
   */
  async findByComponente(
    componenteId: string,
  ): Promise<DocenteComponenteEntity[]> {
    const records = await this.prisma.docente_componente.findMany({
      where: { componente_curricular_id: componenteId },
      include: {
        docente: {
          include: { persona: true },
        },
        componente_curricular: {
          include: { area_curricular: true },
        },
      },
    });

    return records.map((record) =>
      DocenteComponenteEntity.fromPrisma(record),
    );
  }

  /**
   * Actualiza / reasocia una relación docente ↔ componente curricular
   */
  async update(
    docenteId: string,
    componenteId: string,
    datos: DatosActualizacionDocenteComponente,
  ): Promise<DocenteComponenteEntity> {
    await this.findOne(docenteId, componenteId);

    const nuevoDocenteId =
      datos.docenteId ?? datos.docente_id ?? docenteId;
    const nuevoComponenteId =
      datos.componenteCurricularId ??
      datos.componente_curricular_id ??
      componenteId;

    if (nuevoDocenteId === docenteId && nuevoComponenteId === componenteId) {
      return this.findOne(docenteId, componenteId);
    }

    await this.ensureExists(nuevoDocenteId, nuevoComponenteId);

    const record = await this.prisma.$transaction(async (tx) => {
      await tx.docente_componente.delete({
        where: {
          docente_id_componente_curricular_id: {
            docente_id: docenteId,
            componente_curricular_id: componenteId,
          },
        },
      });

      return tx.docente_componente.create({
        data: {
          docente_id: nuevoDocenteId,
          componente_curricular_id: nuevoComponenteId,
        },
        include: {
          docente: {
            include: { persona: true },
          },
          componente_curricular: {
            include: { area_curricular: true },
          },
        },
      });
    });

    return DocenteComponenteEntity.fromPrisma(record);
  }

  /**
   * Elimina físicamente la asociación usando la clave primaria compuesta
   */
  async remove(
    docenteId: string,
    componenteId: string,
  ): Promise<DocenteComponenteEntity> {
    const existing = await this.findOne(docenteId, componenteId);

    await this.prisma.docente_componente.delete({
      where: {
        docente_id_componente_curricular_id: {
          docente_id: docenteId,
          componente_curricular_id: componenteId,
        },
      },
    });

    return existing;
  }
}
