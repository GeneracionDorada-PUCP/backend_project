import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { ComponenteGradoEntity } from '../dominio/componente-grado.entity.js';
import {
  DatosRegistroComponenteGrado,
  DatosActualizacionComponenteGrado,
  FiltroComponenteGrado,
} from '../dominio/componente-grado.types.js';

@Injectable()
export class ComponenteGradoService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica la existencia del componente curricular y del grado escolar
   */
  private async ensureExists(
    componenteId: string,
    gradoId: string,
  ): Promise<void> {
    const [componente, grado] = await Promise.all([
      this.prisma.componente_curricular.findUnique({
        where: { id: componenteId },
      }),
      this.prisma.grado.findUnique({
        where: { id: gradoId },
      }),
    ]);

    if (!componente) {
      throw new NotFoundException(
        `Componente curricular con id '${componenteId}' no existe`,
      );
    }
    if (!grado) {
      throw new NotFoundException(
        `Grado escolar con id '${gradoId}' no existe`,
      );
    }
  }

  /**
   * Registra una nueva asociación entre un componente curricular y un grado escolar
   */
  async create(
    datos: DatosRegistroComponenteGrado,
  ): Promise<ComponenteGradoEntity> {
    const componenteId = datos.componenteCurricularId;
    const gradoId = datos.gradoId;

    if (!componenteId) {
      throw new BadRequestException(
        'El ID del componente curricular es obligatorio',
      );
    }
    if (!gradoId) {
      throw new BadRequestException('El ID del grado escolar es obligatorio');
    }

    await this.ensureExists(componenteId, gradoId);

    try {
      const record = await this.prisma.componente_grado.create({
        data: {
          componente_curricular_id: componenteId,
          grado_id: gradoId,
        },
        include: {
          componente_curricular: {
            include: { area_curricular: true },
          },
          grado: true,
        },
      });

      return ComponenteGradoEntity.fromPrisma(record);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'La relación componente curricular ↔ grado ya está registrada',
        );
      }
      throw err;
    }
  }

  /**
   * Obtiene la lista de asociaciones componente-grado con filtros opcionales
   */
  async findAll(
    filtro?: FiltroComponenteGrado,
  ): Promise<ComponenteGradoEntity[]> {
    const where: Prisma.componente_gradoWhereInput = {};

    if (filtro?.componenteCurricularId) {
      where.componente_curricular_id = filtro.componenteCurricularId;
    }
    if (filtro?.gradoId) {
      where.grado_id = filtro.gradoId;
    }

    const records = await this.prisma.componente_grado.findMany({
      where,
      include: {
        componente_curricular: {
          include: { area_curricular: true },
        },
        grado: true,
      },
    });

    return records.map((record) => ComponenteGradoEntity.fromPrisma(record));
  }

  /**
   * Obtiene una asociación por su clave primaria compuesta
   */
  async findOne(
    componenteId: string,
    gradoId: string,
  ): Promise<ComponenteGradoEntity> {
    const record = await this.prisma.componente_grado.findUnique({
      where: {
        componente_curricular_id_grado_id: {
          componente_curricular_id: componenteId,
          grado_id: gradoId,
        },
      },
      include: {
        componente_curricular: {
          include: { area_curricular: true },
        },
        grado: true,
      },
    });

    if (!record) {
      throw new NotFoundException(
        `Relación componente curricular (${componenteId}) ↔ grado (${gradoId}) no encontrada`,
      );
    }

    return ComponenteGradoEntity.fromPrisma(record);
  }

  /**
   * Obtiene los grados asociados a un componente curricular
   */
  async findByComponente(
    componenteId: string,
  ): Promise<ComponenteGradoEntity[]> {
    const records = await this.prisma.componente_grado.findMany({
      where: { componente_curricular_id: componenteId },
      include: {
        componente_curricular: {
          include: { area_curricular: true },
        },
        grado: true,
      },
    });

    return records.map((record) => ComponenteGradoEntity.fromPrisma(record));
  }

  /**
   * Obtiene los componentes curriculares asociados a un grado escolar
   */
  async findByGrado(gradoId: string): Promise<ComponenteGradoEntity[]> {
    const records = await this.prisma.componente_grado.findMany({
      where: { grado_id: gradoId },
      include: {
        componente_curricular: {
          include: { area_curricular: true },
        },
        grado: true,
      },
    });

    return records.map((record) => ComponenteGradoEntity.fromPrisma(record));
  }

  /**
   * Actualiza / reasocia una relación componente curricular ↔ grado escolar
   */
  async update(
    componenteId: string,
    gradoId: string,
    datos: DatosActualizacionComponenteGrado,
  ): Promise<ComponenteGradoEntity> {
    await this.findOne(componenteId, gradoId);

    const nuevoComponenteId = datos.componenteCurricularId ?? componenteId;
    const nuevoGradoId = datos.gradoId ?? gradoId;

    if (nuevoComponenteId === componenteId && nuevoGradoId === gradoId) {
      return this.findOne(componenteId, gradoId);
    }

    await this.ensureExists(nuevoComponenteId, nuevoGradoId);

    const record = await this.prisma.$transaction(async (tx) => {
      await tx.componente_grado.delete({
        where: {
          componente_curricular_id_grado_id: {
            componente_curricular_id: componenteId,
            grado_id: gradoId,
          },
        },
      });

      return tx.componente_grado.create({
        data: {
          componente_curricular_id: nuevoComponenteId,
          grado_id: nuevoGradoId,
        },
        include: {
          componente_curricular: {
            include: { area_curricular: true },
          },
          grado: true,
        },
      });
    });

    return ComponenteGradoEntity.fromPrisma(record);
  }

  /**
   * Elimina físicamente la asociación usando la clave primaria compuesta
   */
  async remove(
    componenteId: string,
    gradoId: string,
  ): Promise<ComponenteGradoEntity> {
    const existing = await this.findOne(componenteId, gradoId);

    await this.prisma.componente_grado.delete({
      where: {
        componente_curricular_id_grado_id: {
          componente_curricular_id: componenteId,
          grado_id: gradoId,
        },
      },
    });

    return existing;
  }
}
