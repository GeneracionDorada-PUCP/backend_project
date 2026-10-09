import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { LoggerService } from '../../../../common/logger/logger.service.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { GradoEntity } from '../dominio/grado.entity.js';
import {
  DatosRegistroGrado,
  DatosActualizacionGrado,
  FiltroGrado,
} from '../dominio/grado.types.js';

/**
 * @description Servicio para la administración del catálogo de grados escolares y sus secciones por año lectivo
 */
@Injectable()
export class GradoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Valida la restricción CHECK edad_inferior <= edad_superior
   */
  private validateEdades(edadInferior: number, edadSuperior: number): void {
    if (edadInferior > edadSuperior) {
      throw new BadRequestException(
        'La edad inferior debe ser menor o igual a la edad superior',
      );
    }
  }

  /**
   * Registra un nuevo grado escolar
   */
  async create(datos: DatosRegistroGrado): Promise<GradoEntity> {
    this.logger.log(`Registrando nuevo grado escolar: '${datos.nombre}'`);
    this.validateEdades(datos.edadInferior, datos.edadSuperior);

    const existingName = await this.prisma.grado.findFirst({
      where: {
        nombre: { equals: datos.nombre, mode: 'insensitive' },
        fecha_eliminacion: null,
      },
    });
    if (existingName) {
      throw new ConflictException(
        `El nombre de grado '${datos.nombre}' ya está registrado`,
      );
    }

    try {
      const record = await this.prisma.grado.create({
        data: {
          nombre: datos.nombre,
          edad_inferior: datos.edadInferior,
          edad_superior: datos.edadSuperior,
          vigente: datos.vigente ?? true,
        },
      });
      return GradoEntity.fromPrisma(record);
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `El nombre de grado '${datos.nombre}' ya está registrado`,
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de grados escolares excluyendo los eliminados lógicamente
   */
  async findAll(filtro?: FiltroGrado): Promise<GradoEntity[]> {
    this.logger.log(
      `Consultando catálogo de grados escolares (filtro: ${JSON.stringify(filtro ?? {})})`,
    );

    if (filtro?.anioEscolarId) {
      const anio = await this.prisma.anio_escolar.findUnique({
        where: { id: filtro.anioEscolarId },
      });
      if (!anio) {
        throw new NotFoundException(
          `Año escolar con id '${filtro.anioEscolarId}' no encontrado`,
        );
      }
    }

    const where: Prisma.gradoWhereInput = {
      fecha_eliminacion: null,
    };

    if (filtro?.vigente !== undefined) {
      where.vigente = filtro.vigente;
    }

    if (filtro?.buscar) {
      where.nombre = { contains: filtro.buscar, mode: 'insensitive' };
    }

    const records = await this.prisma.grado.findMany({
      where,
      include: filtro?.anioEscolarId
        ? {
            seccion_grado_anio: {
              where: {
                anio_escolar_id: filtro.anioEscolarId,
              },
              include: {
                docente: {
                  include: {
                    persona: true,
                  },
                },
              },
              orderBy: {
                nombre: 'asc',
              },
            },
          }
        : undefined,
      orderBy: {
        nombre: 'asc',
      },
    });

    return records.map((record) => GradoEntity.fromPrisma(record));
  }

  /**
   * Busca un grado activo por su identificador UUID
   */
  async findOne(id: string): Promise<GradoEntity> {
    const record = await this.prisma.grado.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });
    if (!record) {
      throw new NotFoundException(`Grado con id '${id}' no encontrado`);
    }
    return GradoEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de un grado escolar validando CHECK de edades y unicidad de nombre
   */
  async update(
    id: string,
    datos: DatosActualizacionGrado,
  ): Promise<GradoEntity> {
    const existing = await this.prisma.grado.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });
    if (!existing) {
      throw new NotFoundException(`Grado con id '${id}' no encontrado`);
    }

    const edadInferiorEfectiva =
      datos.edadInferior !== undefined ? datos.edadInferior : existing.edad_inferior;
    const edadSuperiorEfectiva =
      datos.edadSuperior !== undefined ? datos.edadSuperior : existing.edad_superior;

    if (datos.edadInferior !== undefined || datos.edadSuperior !== undefined) {
      this.validateEdades(edadInferiorEfectiva, edadSuperiorEfectiva);
    }

    if (
      datos.nombre &&
      datos.nombre.toLowerCase() !== existing.nombre.toLowerCase()
    ) {
      const duplicate = await this.prisma.grado.findFirst({
        where: {
          nombre: { equals: datos.nombre, mode: 'insensitive' },
          fecha_eliminacion: null,
          NOT: { id },
        },
      });
      if (duplicate) {
        throw new ConflictException(
          `El nombre de grado '${datos.nombre}' ya está registrado`,
        );
      }
    }

    const data: Prisma.gradoUpdateInput = {};
    if (datos.nombre !== undefined) data.nombre = datos.nombre;
    if (datos.edadInferior !== undefined) data.edad_inferior = datos.edadInferior;
    if (datos.edadSuperior !== undefined) data.edad_superior = datos.edadSuperior;
    if (datos.vigente !== undefined) data.vigente = datos.vigente;

    try {
      const updated = await this.prisma.grado.update({
        where: { id },
        data,
      });
      return GradoEntity.fromPrisma(updated);
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `El nombre de grado '${datos.nombre}' ya está registrado`,
        );
      }
      throw error;
    }
  }

  /**
   * Realiza un borrado lógico (soft-delete) estableciendo fecha_eliminacion y vigente = false
   */
  async remove(id: string): Promise<GradoEntity> {
    const existing = await this.prisma.grado.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });
    if (!existing) {
      throw new NotFoundException(`Grado con id '${id}' no encontrado`);
    }

    const updated = await this.prisma.grado.update({
      where: { id },
      data: {
        fecha_eliminacion: new Date(),
        vigente: false,
      },
    });
    return GradoEntity.fromPrisma(updated);
  }
}
