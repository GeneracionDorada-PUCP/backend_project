import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { AreaCurricularEntity } from '../dominio/area-curricular.entity.js';
import {
  DatosRegistroAreaCurricular,
  DatosActualizacionAreaCurricular,
  FiltroAreaCurricular,
} from '../dominio/area-curricular.types.js';

@Injectable()
export class AreasCurricularesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra una nueva área curricular
   */
  async create(datos: DatosRegistroAreaCurricular): Promise<AreaCurricularEntity> {
    const record = await this.prisma.area_curricular.create({
      data: {
        nombre: datos.nombre,
        descripcion: datos.descripcion,
        vigencia: datos.vigencia ?? true,
      },
    });
    return AreaCurricularEntity.fromPrisma(record);
  }

  /**
   * Lista áreas curriculares activas (no eliminadas) con filtros opcionales
   */
  async findAll(filtro?: FiltroAreaCurricular): Promise<AreaCurricularEntity[]> {
    const where: Prisma.area_curricularWhereInput = {
      fecha_eliminacion: null,
    };

    if (filtro?.vigencia !== undefined) {
      where.vigencia = filtro.vigencia;
    }

    if (filtro?.buscar && filtro.buscar.trim().length > 0) {
      const texto = filtro.buscar.trim();
      where.OR = [
        { nombre: { contains: texto, mode: 'insensitive' } },
        { descripcion: { contains: texto, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.area_curricular.findMany({
      where,
      include: {
        competencia: {
          where: { fecha_eliminacion: null },
          orderBy: [{ ciclo: 'asc' }, { nombre: 'asc' }],
        },
      },
      orderBy: { nombre: 'asc' },
    });
    return records.map((record) => AreaCurricularEntity.fromPrisma(record));
  }

  /**
   * Obtiene un área curricular por su identificador UUID
   */
  async findOne(id: string): Promise<AreaCurricularEntity> {
    const record = await this.prisma.area_curricular.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
      include: {
        competencia: {
          where: { fecha_eliminacion: null },
          orderBy: [{ ciclo: 'asc' }, { nombre: 'asc' }],
        },
      },
    });
    if (!record) {
      throw new NotFoundException(`Área curricular con id '${id}' no encontrada`);
    }
    return AreaCurricularEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de un área curricular
   */
  async update(id: string, datos: DatosActualizacionAreaCurricular): Promise<AreaCurricularEntity> {
    const existing = await this.prisma.area_curricular.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });
    if (!existing) {
      throw new NotFoundException(`Área curricular con id '${id}' no encontrada`);
    }

    const data: Prisma.area_curricularUpdateInput = {};
    if (datos.nombre !== undefined) {
      data.nombre = datos.nombre;
    }
    if (datos.descripcion !== undefined) {
      data.descripcion = datos.descripcion;
    }
    if (datos.vigencia !== undefined) {
      data.vigencia = datos.vigencia;
    }

    const updated = await this.prisma.area_curricular.update({
      where: { id },
      data,
      include: {
        competencia: {
          where: { fecha_eliminacion: null },
          orderBy: [{ ciclo: 'asc' }, { nombre: 'asc' }],
        },
      },
    });
    return AreaCurricularEntity.fromPrisma(updated);
  }

  /**
   * Realiza un borrado lógico (soft-delete) estableciendo fecha_eliminacion y vigencia = false
   */
  async remove(id: string): Promise<AreaCurricularEntity> {
    const existing = await this.prisma.area_curricular.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });
    if (!existing) {
      throw new NotFoundException(`Área curricular con id '${id}' no encontrada`);
    }

    const updated = await this.prisma.area_curricular.update({
      where: { id },
      data: {
        fecha_eliminacion: new Date(),
        vigencia: false,
      },
      include: {
        competencia: {
          where: { fecha_eliminacion: null },
          orderBy: [{ ciclo: 'asc' }, { nombre: 'asc' }],
        },
      },
    });
    return AreaCurricularEntity.fromPrisma(updated);
  }
}
