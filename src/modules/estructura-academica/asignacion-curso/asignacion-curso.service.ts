import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateAsignacionCursoDto } from './dto/create-asignacion-curso.dto.js';
import { UpdateAsignacionCursoDto } from './dto/update-asignacion-curso.dto.js';

@Injectable()
export class AsignacionCursoService {
  constructor(private readonly prisma: PrismaService) {}

  /** Verifica que los FK existan antes de crear / actualizar */
  private async ensureFKsExist(dto: Partial<CreateAsignacionCursoDto>) {
    if (dto.horario_id) {
      const horario = await this.prisma.horario.findUnique({
        where: { id: dto.horario_id },
      });
      if (!horario) {
        throw new BadRequestException(
          `Horario con id '\${dto.horario_id}' no existe`,
        );
      }
    }
    if (dto.componente_curricular_id) {
      const comp = await this.prisma.componente_curricular.findUnique({
        where: { id: dto.componente_curricular_id },
      });
      if (!comp) {
        throw new BadRequestException(
          `Componente curricular con id '\${dto.componente_curricular_id}' no existe`,
        );
      }
    }
    if (dto.docente_id) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: dto.docente_id },
      });
      if (!docente) {
        throw new BadRequestException(
          `Docente con id '\${dto.docente_id}' no existe`,
        );
      }
    }
  }

  /** CREATE */
  async create(dto: CreateAsignacionCursoDto) {
    await this.ensureFKsExist(dto);
    return this.prisma.asignacion_curso.create({
      data: {
        horario_id: dto.horario_id,
        componente_curricular_id: dto.componente_curricular_id,
        docente_id: dto.docente_id,
      },
    });
  }

  /** LIST ALL */
  async findAll() {
    return this.prisma.asignacion_curso.findMany({
      include: {
        horario: true,
        componente_curricular: true,
        docente: true,
      },
    });
  }

  /** FIND BY ID */
  async findOne(id: string) {
    const asign = await this.prisma.asignacion_curso.findUnique({
      where: { id },
      include: {
        horario: true,
        componente_curricular: true,
        docente: true,
      },
    });
    if (!asign) {
      throw new NotFoundException(
        `Asignación de curso con id '\${id}' no encontrada`,
      );
    }
    return asign;
  }

  /** LIST BY docente */
  async findByDocente(docenteId: string) {
    return this.prisma.asignacion_curso.findMany({
      where: { docente_id: docenteId },
      include: { horario: true, componente_curricular: true },
    });
  }

  /** LIST BY componente curricular */
  async findByComponente(componenteId: string) {
    return this.prisma.asignacion_curso.findMany({
      where: { componente_curricular_id: componenteId },
      include: { horario: true, docente: true },
    });
  }

  /** LIST BY horario */
  async findByHorario(horarioId: string) {
    return this.prisma.asignacion_curso.findMany({
      where: { horario_id: horarioId },
      include: { docente: true, componente_curricular: true },
    });
  }

  /** UPDATE (partial) */
  async update(id: string, dto: UpdateAsignacionCursoDto) {
    // Verificar existencia de la asignación
    const existing = await this.prisma.asignacion_curso.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Asignación de curso con id '\${id}' no encontrada`,
      );
    }
    // validar cualquier FK que venga
    await this.ensureFKsExist(dto);
    return this.prisma.asignacion_curso.update({
      where: { id },
      data: { ...dto },
    });
  }

  /** DELETE */
  async remove(id: string) {
    // Verificar existencia
    const asign = await this.prisma.asignacion_curso.findUnique({
      where: { id },
    });
    if (!asign) {
      throw new NotFoundException(
        `Asignación de curso con id '\${id}' no encontrada`,
      );
    }
    // Chequear dependencias
    const bloque = await this.prisma.bloque_horario.findFirst({
      where: { asignacion_curso_id: id },
    });
    if (bloque) {
      throw new ConflictException(
        'No se puede eliminar la asignación porque existen bloques de horario asociados',
      );
    }
    const entreg = await this.prisma.entregable.findFirst({
      where: { asignacion_curso_id: id },
    });
    if (entreg) {
      throw new ConflictException(
        'No se puede eliminar la asignación porque existen entregables asociados',
      );
    }
    return this.prisma.asignacion_curso.delete({ where: { id } });
  }
}
