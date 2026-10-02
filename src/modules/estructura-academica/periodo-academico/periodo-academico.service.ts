import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreatePeriodoAcademicoDto } from './dto/create-periodo-academico.dto.js';
import { UpdatePeriodoAcademicoDto } from './dto/update-periodo-academico.dto.js';

@Injectable()
export class PeriodoAcademicoService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePeriodoAcademicoDto) {
    // Validate anio_escolar exists
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: dto.anio_escolar_id },
    });
    if (!anio) {
      throw new BadRequestException('Año escolar no encontrado');
    }
    // Validate dates
    if (new Date(dto.fecha_inicio) >= new Date(dto.fecha_fin)) {
      throw new BadRequestException(
        'fecha_inicio debe ser anterior a fecha_fin',
      );
    }
    return this.prisma.periodo_academico.create({
      data: {
        ...dto,
        fecha_inicio: new Date(dto.fecha_inicio),
        fecha_fin: new Date(dto.fecha_fin),
      },
    });
  }

  async findAll() {
    return this.prisma.periodo_academico.findMany({
      include: { anio_escolar: true },
    });
  }

  async findOne(id: string) {
    const periodo = await this.prisma.periodo_academico.findUnique({
      where: { id },
      include: { anio_escolar: true },
    });
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    return periodo;
  }

  async update(id: string, dto: UpdatePeriodoAcademicoDto) {
    // If anio_escolar_id is being changed, validate existence
    if (dto.anio_escolar_id) {
      const anio = await this.prisma.anio_escolar.findUnique({
        where: { id: dto.anio_escolar_id },
      });
      if (!anio) {
        throw new BadRequestException('Año escolar no encontrado');
      }
    }
    // Validate dates if both supplied
    if (dto.fecha_inicio && dto.fecha_fin) {
      if (new Date(dto.fecha_inicio) >= new Date(dto.fecha_fin)) {
        throw new BadRequestException(
          'fecha_inicio debe ser anterior a fecha_fin',
        );
      }
    }
    const data: any = { ...dto };
    if (dto.fecha_inicio) {
      data.fecha_inicio = new Date(dto.fecha_inicio);
    }
    if (dto.fecha_fin) {
      data.fecha_fin = new Date(dto.fecha_fin);
    }
    return this.prisma.periodo_academico.update({
      where: { id },
      data,
    });
  }

  async remove(id: string) {
    // Check for entregables
    const entregableCount = await this.prisma.entregable.count({
      where: { periodo_academico_id: id },
    });
    if (entregableCount > 0) {
      throw new ConflictException(
        'No se puede eliminar, existen entregables asociados',
      );
    }
    // Check for notas de competencia por periodo
    const notaCount = await this.prisma.nota_competencia_periodo.count({
      where: { periodo_academico_id: id },
    });
    if (notaCount > 0) {
      throw new ConflictException(
        'No se puede eliminar, existen notas de competencia asociadas',
      );
    }
    return this.prisma.periodo_academico.delete({ where: { id } });
  }
}
