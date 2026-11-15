import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { NombreInstitucionService } from './nombre-institucion.service.js';
import { InstitucionEntity } from '../dominio/institucion.entity.js';
import {
  DatosRegistroInstitucion,
  DatosActualizacionInstitucion,
  FiltroInstitucion,
} from '../dominio/institucion.types.js';

@Injectable()
export class InstitucionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nombreInstitucion: NombreInstitucionService,
  ) {}

  /**
   * Registra una nueva institución educativa
   */
  async create(datos: DatosRegistroInstitucion): Promise<InstitucionEntity> {
    try {
      const record = await this.prisma.institucion.create({
        data: {
          nombre: datos.nombre,
          codigo_modular: datos.codigoModular,
          direccion: datos.direccion,
          telefono: datos.telefono,
          correo: datos.correo,
        },
      });
      this.nombreInstitucion.invalidar();
      return InstitucionEntity.fromPrisma(record);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          `El código modular '${datos.codigoModular}' ya está registrado`,
        );
      }
      throw error;
    }
  }

  /**
   * Lista instituciones educativas con filtros opcionales
   */
  async findAll(filtro?: FiltroInstitucion): Promise<InstitucionEntity[]> {
    const where: Prisma.institucionWhereInput = {};

    if (filtro?.buscar) {
      where.OR = [
        { nombre: { contains: filtro.buscar, mode: 'insensitive' } },
        { codigo_modular: { contains: filtro.buscar, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.institucion.findMany({ where });
    return records.map((record) => InstitucionEntity.fromPrisma(record));
  }

  /**
   * Obtiene el detalle de una institución por su identificador UUID
   */
  async findOne(id: string): Promise<InstitucionEntity> {
    const record = await this.prisma.institucion.findUnique({
      where: { id },
    });
    if (!record) {
      throw new NotFoundException(`Institución con id '${id}' no encontrada`);
    }
    return InstitucionEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de una institución educativa
   */
  async update(id: string, datos: DatosActualizacionInstitucion): Promise<InstitucionEntity> {
    const existing = await this.prisma.institucion.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Institución con id '${id}' no encontrada`);
    }

    const data: Prisma.institucionUpdateInput = {};
    if (datos.nombre !== undefined) {
      data.nombre = datos.nombre;
    }
    if (datos.codigoModular !== undefined) {
      data.codigo_modular = datos.codigoModular;
    }
    if (datos.direccion !== undefined) {
      data.direccion = datos.direccion;
    }
    if (datos.telefono !== undefined) {
      data.telefono = datos.telefono;
    }
    if (datos.correo !== undefined) {
      data.correo = datos.correo;
    }

    try {
      const updated = await this.prisma.institucion.update({
        where: { id },
        data,
      });
      this.nombreInstitucion.invalidar();
      return InstitucionEntity.fromPrisma(updated);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          `El código modular '${datos.codigoModular}' ya está registrado`,
        );
      }
      throw error;
    }
  }

  /**
   * Elimina una institución educativa verificando que no existan años escolares dependientes
   */
  async remove(id: string): Promise<InstitucionEntity> {
    const existing = await this.prisma.institucion.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Institución con id '${id}' no encontrada`);
    }

    const dependent = await this.prisma.anio_escolar.findFirst({
      where: { institucion_id: id },
    });
    if (dependent) {
      throw new ConflictException(
        'No se puede eliminar la institución porque tiene años escolares asociados',
      );
    }

    const deleted = await this.prisma.institucion.delete({ where: { id } });
    this.nombreInstitucion.invalidar();
    return InstitucionEntity.fromPrisma(deleted);
  }
}
