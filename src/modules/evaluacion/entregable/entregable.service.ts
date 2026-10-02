import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateEntregableDto } from './dto/create-entregable.dto.js';
import { UpdateEntregableDto } from './dto/update-entregable.dto.js';

@Injectable()
export class EntregableService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateEntregableDto) {
    // Validar asignacion_curso
    const asignacion = await this.prisma.asignacion_curso.findUnique({
      where: { id: dto.asignacion_curso_id },
    });
    if (!asignacion) {
      throw new BadRequestException('Asignación de curso no encontrada');
    }

    // Validar periodo_academico
    const periodo = await this.prisma.periodo_academico.findUnique({
      where: { id: dto.periodo_academico_id },
    });
    if (!periodo) {
      throw new BadRequestException('Periodo académico no encontrado');
    }

    // Validar competencia si se proporciona
    if (dto.competencia_id) {
      const competencia = await this.prisma.competencia.findUnique({
        where: { id: dto.competencia_id },
      });
      if (!competencia) {
        throw new BadRequestException('Competencia no encontrada');
      }
    }

    // Validar entregable padre si se proporciona
    if (dto.entregable_padre_id) {
      const padre = await this.prisma.entregable.findUnique({
        where: { id: dto.entregable_padre_id },
      });
      if (!padre) {
        throw new BadRequestException('Entregable padre no encontrado');
      }
    }

    const data: any = { ...dto };
    if (dto.fecha_limite) {
      data.fecha_limite = new Date(dto.fecha_limite);
    }

    return this.prisma.entregable.create({
      data,
    });
  }

  async findAll() {
    return this.prisma.entregable.findMany({
      include: {
        asignacion_curso: true,
        periodo_academico: true,
        competencia: true,
      },
    });
  }

  async findOne(id: string) {
    const entregable = await this.prisma.entregable.findUnique({
      where: { id },
      include: {
        asignacion_curso: true,
        periodo_academico: true,
        competencia: true,
      },
    });
    if (!entregable) {
      throw new NotFoundException(`Entregable con id '${id}' no encontrado`);
    }
    return entregable;
  }

  async update(id: string, dto: UpdateEntregableDto) {
    await this.findOne(id);

    if (dto.asignacion_curso_id) {
      const asignacion = await this.prisma.asignacion_curso.findUnique({
        where: { id: dto.asignacion_curso_id },
      });
      if (!asignacion) {
        throw new BadRequestException('Asignación de curso no encontrada');
      }
    }

    if (dto.periodo_academico_id) {
      const periodo = await this.prisma.periodo_academico.findUnique({
        where: { id: dto.periodo_academico_id },
      });
      if (!periodo) {
        throw new BadRequestException('Periodo académico no encontrado');
      }
    }

    if (dto.competencia_id) {
      const competencia = await this.prisma.competencia.findUnique({
        where: { id: dto.competencia_id },
      });
      if (!competencia) {
        throw new BadRequestException('Competencia no encontrada');
      }
    }

    if (dto.entregable_padre_id) {
      if (dto.entregable_padre_id === id) {
        throw new BadRequestException(
          'Un entregable no puede ser padre de sí mismo',
        );
      }
      const padre = await this.prisma.entregable.findUnique({
        where: { id: dto.entregable_padre_id },
      });
      if (!padre) {
        throw new BadRequestException('Entregable padre no encontrado');
      }
    }

    const data: any = { ...dto };
    if (dto.fecha_limite) {
      data.fecha_limite = new Date(dto.fecha_limite);
    }

    return this.prisma.entregable.update({
      where: { id },
      data,
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    const evidenciaCount = await this.prisma.evidencia.count({
      where: { entregable_id: id },
    });
    if (evidenciaCount > 0) {
      throw new ConflictException(
        'No se puede eliminar, existen evidencias asociadas',
      );
    }

    const subEntregablesCount = await this.prisma.entregable.count({
      where: { entregable_padre_id: id },
    });
    if (subEntregablesCount > 0) {
      throw new ConflictException(
        'No se puede eliminar, existen sub-entregables asociados',
      );
    }

    return this.prisma.entregable.delete({
      where: { id },
    });
  }
}
