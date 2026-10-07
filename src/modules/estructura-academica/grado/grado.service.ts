import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { LoggerService } from '../../../common/logger/logger.service.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateGradoDto } from './dto/create-grado.dto.js';
import { UpdateGradoDto } from './dto/update-grado.dto.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Servicio para la administración del catálogo de grados escolares y sus secciones por año lectivo (AC/OP 1.5)
 */
@Injectable()
export class GradoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Registra un nuevo grado escolar
   * @param dto Datos del grado a registrar
   * @returns Grado creado
   * @throws {ConflictException} Si el nombre del grado ya existe
   */
  async create(dto: CreateGradoDto) {
    this.logger.log(`Registrando nuevo grado escolar: '${dto.nombre}'`);
    try {
      return await this.prisma.grado.create({
        data: dto,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `El nombre de grado '${dto.nombre}' ya está registrado`,
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de grados escolares vigentes, opcionalmente incluyendo sus secciones para un año escolar
   * @param anioEscolarId Identificador UUID opcional del año escolar para incluir secciones asociadas
   * @returns Lista de grados vigentes ordenados alfabéticamente
   * @throws {NotFoundException} Si se proporciona un año escolar y este no existe
   */
  async findAll(anioEscolarId?: string) {
    this.logger.log(
      `Consultando catálogo de grados vigentes (anioEscolarId: ${anioEscolarId ?? 'no provisto'})`,
    );

    if (anioEscolarId) {
      const anio = await this.prisma.anio_escolar.findUnique({
        where: { id: anioEscolarId },
      });
      if (!anio) {
        throw new NotFoundException(
          `Año escolar con id '${anioEscolarId}' no encontrado`,
        );
      }
    }

    return this.prisma.grado.findMany({
      where: {
        vigente: true,
      },
      include: anioEscolarId
        ? {
            seccion_grado_anio: {
              where: {
                anio_escolar_id: anioEscolarId,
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
  }

  /**
   * Busca un grado por su identificador UUID
   * @param id Identificador UUID del grado
   * @returns Registro del grado encontrado
   * @throws {NotFoundException} Si el grado no existe
   */
  async findOne(id: string) {
    const record = await this.prisma.grado.findUnique({ where: { id } });
    if (!record) {
      throw new NotFoundException(`Grado con id '${id}' no encontrado`);
    }
    return record;
  }

  /**
   * Actualiza los datos de un grado escolar
   * @param id Identificador UUID del grado
   * @param dto Datos a actualizar
   * @returns Grado actualizado
   * @throws {NotFoundException} Si el grado no existe
   * @throws {ConflictException} Si el nuevo nombre colisiona con otro grado
   */
  async update(id: string, dto: UpdateGradoDto) {
    const existing = await this.prisma.grado.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Grado con id '${id}' no encontrado`);
    }
    try {
      return await this.prisma.grado.update({
        where: { id },
        data: dto,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `El nombre de grado '${dto.nombre}' ya está registrado`,
        );
      }
      throw error;
    }
  }

  /**
   * Realiza un borrado lógico (soft-delete) del grado desactivando su vigencia
   * @param id Identificador UUID del grado
   * @returns Grado con vigente = false
   * @throws {NotFoundException} Si el grado no existe
   */
  async remove(id: string) {
    const existing = await this.prisma.grado.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Grado con id '${id}' no encontrado`);
    }

    return await this.prisma.grado.update({
      where: { id },
      data: { vigente: false },
    });
  }
}
