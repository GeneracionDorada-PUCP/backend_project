import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateComponenteCurricularDto } from './dto/create-componente-curricular.dto.js';
import { UpdateComponenteCurricularDto } from './dto/update-componente-curricular.dto.js';

@Injectable()
export class ComponenteCurricularService {
  constructor(private readonly prisma: PrismaService) {}

  /** Create a new Componente Curricular */
  async create(dto: CreateComponenteCurricularDto) {
    // Verify Area Curricular exists
    const area = await this.prisma.area_curricular.findUnique({
      where: { id: dto.area_curricular_id },
    });
    if (!area) {
      throw new BadRequestException(
        `Area curricular con id ${dto.area_curricular_id} no encontrada`,
      );
    }

    // Unique constraint checks (if any) – none defined beyond PK/FK
    const created = await this.prisma.componente_curricular.create({
      data: {
        area_curricular_id: dto.area_curricular_id,
        horas_semanas: dto.horas_semanas,
        descripcion: dto.descripcion,
      },
      include: { area_curricular: true },
    });
    return created;
  }

  /** List all componentes curriculares */
  findAll() {
    return this.prisma.componente_curricular.findMany({
      include: { area_curricular: true },
    });
  }

  /** Find one by id */
  async findOne(id: string) {
    const comp = await this.prisma.componente_curricular.findUnique({
      where: { id },
      include: { area_curricular: true },
    });
    if (!comp) {
      throw new NotFoundException(
        `Componente Curricular con ID ${id} no encontrado`,
      );
    }
    return comp;
  }

  /** Update existing */
  async update(id: string, dto: UpdateComponenteCurricularDto) {
    // Ensure the component exists
    await this.findOne(id);

    // If area_curricular_id is being changed, validate it exists
    if (dto.area_curricular_id) {
      const area = await this.prisma.area_curricular.findUnique({
        where: { id: dto.area_curricular_id },
      });
      if (!area) {
        throw new BadRequestException(
          `Area curricular con id ${dto.area_curricular_id} no encontrada`,
        );
      }
    }

    const updated = await this.prisma.componente_curricular.update({
      where: { id },
      data: {
        area_curricular_id: dto.area_curricular_id,
        horas_semanas: dto.horas_semanas,
        descripcion: dto.descripcion,
      },
      include: { area_curricular: true },
    });
    return updated;
  }

  /** Delete */
  async remove(id: string) {
    // Ensure exists first
    await this.findOne(id);

    // Perform hard delete – Prisma will fail if FK constraints exist (e.g., asignacion_curso)
    await this.prisma.componente_curricular.delete({ where: { id } });
    return { message: 'Componente Curricular eliminado correctamente' };
  }
}
