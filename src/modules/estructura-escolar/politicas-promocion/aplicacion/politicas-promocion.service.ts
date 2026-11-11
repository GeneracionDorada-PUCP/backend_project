import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PoliticaPromocionEntity } from '../dominio/politica-promocion.entity.js';
import {
  DatosRegistroPoliticaPromocion,
  DatosActualizacionPoliticaPromocion,
  FiltroPoliticaPromocion,
  estado_politica,
} from '../dominio/politica-promocion.types.js';

@Injectable()
export class PoliticasPromocionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Crea una nueva política de promoción verificando que la fecha de fin no sea anterior a la de inicio
   */
  async create(datos: DatosRegistroPoliticaPromocion): Promise<PoliticaPromocionEntity> {
    const inicio = new Date(datos.fechaVigenciaInicio);
    const fin = datos.fechaVigenciaFin ? new Date(datos.fechaVigenciaFin) : null;

    if (fin && fin < inicio) {
      throw new BadRequestException(
        'La fecha de fin de vigencia debe ser mayor o igual a la fecha de inicio',
      );
    }

    try {
      const record = await this.prisma.politica_promocion.create({
        data: {
          nombre: datos.nombre,
          version: datos.version,
          fecha_vigencia_inicio: inicio,
          fecha_vigencia_fin: fin,
          fuente_normativa: datos.fuenteNormativa,
          estado: datos.estado ?? estado_politica.VIGENTE,
        },
      });
      return PoliticaPromocionEntity.fromPrisma(record);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya existe una política de promoción con estos datos únicos');
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de políticas de promoción según filtros opcionales
   */
  async findAll(filtro?: FiltroPoliticaPromocion): Promise<PoliticaPromocionEntity[]> {
    const where: Prisma.politica_promocionWhereInput = {};

    if (filtro?.estado) {
      where.estado = filtro.estado;
    }

    if (filtro?.buscar) {
      where.OR = [
        { nombre: { contains: filtro.buscar, mode: 'insensitive' } },
        { version: { contains: filtro.buscar, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.politica_promocion.findMany({ where });
    return records.map((record) => PoliticaPromocionEntity.fromPrisma(record));
  }

  /**
   * Obtiene una política de promoción por su ID
   */
  async findOne(id: string): Promise<PoliticaPromocionEntity> {
    const record = await this.prisma.politica_promocion.findUnique({
      where: { id },
    });
    if (!record) {
      throw new NotFoundException(`Política de promoción con id '${id}' no encontrada`);
    }
    return PoliticaPromocionEntity.fromPrisma(record);
  }

  /**
   * Actualiza una política de promoción validando la consistencia temporal entre fechas
   */
  async update(
    id: string,
    datos: DatosActualizacionPoliticaPromocion,
  ): Promise<PoliticaPromocionEntity> {
    const existing = await this.prisma.politica_promocion.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Política de promoción con id '${id}' no encontrada`);
    }

    const fechaInicioEfectiva =
      datos.fechaVigenciaInicio !== undefined
        ? new Date(datos.fechaVigenciaInicio)
        : existing.fecha_vigencia_inicio;

    const fechaFinEfectiva =
      datos.fechaVigenciaFin !== undefined
        ? datos.fechaVigenciaFin
          ? new Date(datos.fechaVigenciaFin)
          : null
        : existing.fecha_vigencia_fin;

    if (fechaFinEfectiva && fechaFinEfectiva < fechaInicioEfectiva) {
      throw new BadRequestException(
        'La fecha de fin de vigencia debe ser mayor o igual a la fecha de inicio',
      );
    }

    const data: Prisma.politica_promocionUpdateInput = {};
    if (datos.nombre !== undefined) {
      data.nombre = datos.nombre;
    }
    if (datos.version !== undefined) {
      data.version = datos.version;
    }
    if (datos.fechaVigenciaInicio !== undefined) {
      data.fecha_vigencia_inicio = fechaInicioEfectiva;
    }
    if (datos.fechaVigenciaFin !== undefined) {
      data.fecha_vigencia_fin = fechaFinEfectiva;
    }
    if (datos.fuenteNormativa !== undefined) {
      data.fuente_normativa = datos.fuenteNormativa;
    }
    if (datos.estado !== undefined) {
      data.estado = datos.estado;
    }

    try {
      const updated = await this.prisma.politica_promocion.update({
        where: { id },
        data,
      });
      return PoliticaPromocionEntity.fromPrisma(updated);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Conflicto de unicidad al actualizar la política de promoción');
      }
      throw error;
    }
  }

  /**
   * Inactiva suavemente una política de promoción cambiando su estado a INACTIVA
   */
  async remove(id: string): Promise<PoliticaPromocionEntity> {
    const existing = await this.prisma.politica_promocion.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Política de promoción con id '${id}' no encontrada`);
    }

    const updated = await this.prisma.politica_promocion.update({
      where: { id },
      data: { estado: estado_politica.INACTIVA },
    });
    return PoliticaPromocionEntity.fromPrisma(updated);
  }
}
