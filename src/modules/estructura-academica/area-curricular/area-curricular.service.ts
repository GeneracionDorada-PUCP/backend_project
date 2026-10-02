import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateAreaCurricularDto } from './dto/create-area-curricular.dto.js';
import { UpdateAreaCurricularDto } from './dto/update-area-curricular.dto.js';

@Injectable()
export class AreaCurricularService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateAreaCurricularDto) {
    return this.prisma.area_curricular.create({
      data: {
        nombre: dto.nombre,
        descripcion: dto.descripcion,
        vigencia: dto.vigencia ?? true,
      },
    });
  }

  async findAll() {
    return this.prisma.area_curricular.findMany();
  }

  async findOne(id: string) {
    return this.prisma.area_curricular.findUnique({
      where: { id },
    });
  }

  async update(id: string, dto: UpdateAreaCurricularDto) {
    return this.prisma.area_curricular.update({
      where: { id },
      data: { ...dto },
    });
  }

  async remove(id: string) {
    // soft delete: set vigencia false
    return this.prisma.area_curricular.update({
      where: { id },
      data: { vigencia: false },
    });
  }
}
