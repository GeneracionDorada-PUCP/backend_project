import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateHorarioDto, EstadoHorario } from './dto/create-horario.dto.js';
import { UpdateHorarioDto } from './dto/update-horario.dto.js';

@Injectable()
export class HorarioService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureSeccionExists(id: string) {
    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
    });
    if (!seccion) {
      throw new BadRequestException(
        `Sección grado año con id '${id}' no existe`,
      );
    }
  }

  private validateBusinessRules(dto: Partial<CreateHorarioDto>) {
    if (dto.estado === EstadoHorario.Publicado) {
      if (!dto.fecha_publicacion) {
        throw new BadRequestException(
          'fecha_publicacion es requerida cuando estado = Publicado',
        );
      }
    } else if (dto.estado === EstadoHorario.Borrador) {
      if (dto.fecha_publicacion) {
        throw new BadRequestException(
          'fecha_publicacion debe ser null cuando estado = Borrador',
        );
      }
    }
  }

  async create(dto: CreateHorarioDto) {
    await this.ensureSeccionExists(dto.seccion_grado_anio_id);
    this.validateBusinessRules(dto);
    try {
      return await this.prisma.horario.create({ data: dto as any });
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Ya existe un horario para la sección indicada',
        );
      }
      throw error;
    }
  }

  async findAll() {
    return this.prisma.horario.findMany({
      include: { seccion_grado_anio: true },
    });
  }

  async findOne(id: string) {
    const record = await this.prisma.horario.findUnique({
      where: { id },
      include: { seccion_grado_anio: true },
    });
    if (!record) {
      throw new NotFoundException(`Horario con id '${id}' no encontrado`);
    }
    return record;
  }

  async update(id: string, dto: UpdateHorarioDto) {
    const existing = await this.prisma.horario.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Horario con id '${id}' no encontrado`);
    }
    if (dto.seccion_grado_anio_id) {
      await this.ensureSeccionExists(dto.seccion_grado_anio_id);
    }
    this.validateBusinessRules(dto);
    try {
      return await this.prisma.horario.update({
        where: { id },
        data: dto as any,
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Violación de restricción única: sección ya tiene horario',
        );
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.horario.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Horario con id '${id}' no encontrado`);
    }
    const asignacion = await this.prisma.asignacion_curso.findFirst({
      where: { horario_id: id },
    });
    if (asignacion) {
      throw new ConflictException(
        'No se puede eliminar: existen asignaciones de curso asociadas',
      );
    }
    return this.prisma.horario.delete({ where: { id } });
  }
}
