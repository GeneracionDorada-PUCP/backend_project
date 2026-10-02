import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreatePoliticaPromocionDto } from './dto/create-politica-promocion.dto.js';
import { UpdatePoliticaPromocionDto } from './dto/update-politica-promocion.dto.js';

@Injectable()
export class PoliticaPromocionService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePoliticaPromocionDto) {
    try {
      const data: any = { ...dto };
      if (dto.fecha_vigencia_inicio) {
        data.fecha_vigencia_inicio = new Date(dto.fecha_vigencia_inicio);
      }
      if (dto.fecha_vigencia_fin) {
        data.fecha_vigencia_fin = new Date(dto.fecha_vigencia_fin);
      }
      return await this.prisma.politica_promocion.create({ data });
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException('El nombre de política ya está registrado');
      }
      throw error;
    }
  }

  async findAll() {
    return this.prisma.politica_promocion.findMany();
  }

  async findOne(id: string) {
    const record = await this.prisma.politica_promocion.findUnique({
      where: { id },
    });
    if (!record) {
      throw new NotFoundException(
        `Política de promoción con id '${id}' no encontrada`,
      );
    }
    return record;
  }

  async update(id: string, dto: UpdatePoliticaPromocionDto) {
    const existing = await this.prisma.politica_promocion.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Política de promoción con id '${id}' no encontrada`,
      );
    }
    try {
      const data: any = { ...dto };
      if (dto.fecha_vigencia_inicio) {
        data.fecha_vigencia_inicio = new Date(dto.fecha_vigencia_inicio);
      }
      if (dto.fecha_vigencia_fin) {
        data.fecha_vigencia_fin = new Date(dto.fecha_vigencia_fin);
      }
      return await this.prisma.politica_promocion.update({
        where: { id },
        data,
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Violación de unicidad al actualizar la política',
        );
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.politica_promocion.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Política de promoción con id '${id}' no encontrada`,
      );
    }
    const dependent = await this.prisma.anio_escolar.findFirst({
      where: { politica_promocion_id: id },
    });
    if (dependent) {
      throw new ConflictException(
        'No se puede eliminar la política porque tiene años escolares asociados',
      );
    }
    return this.prisma.politica_promocion.delete({ where: { id } });
  }
}
