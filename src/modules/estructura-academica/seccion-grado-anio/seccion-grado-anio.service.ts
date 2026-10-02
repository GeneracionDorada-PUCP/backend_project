import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateSeccionGradoAnioDto } from './dto/create-seccion-grado-anio.dto.js';
import { UpdateSeccionGradoAnioDto } from './dto/update-seccion-grado-anio.dto.js';

@Injectable()
export class SeccionGradoAnioService {
  constructor(private readonly prisma: PrismaService) {}

  /** Verify foreign keys existence */
  private async ensureFKsExist(dto: Partial<CreateSeccionGradoAnioDto>) {
    if (dto.anio_escolar_id) {
      const anio = await this.prisma.anio_escolar.findUnique({
        where: { id: dto.anio_escolar_id },
      });
      if (!anio) {
        throw new BadRequestException(
          `Año escolar con id '${dto.anio_escolar_id}' no existe`,
        );
      }
    }
    if (dto.grado_id) {
      const grado = await this.prisma.grado.findUnique({
        where: { id: dto.grado_id },
      });
      if (!grado) {
        throw new BadRequestException(
          `Grado con id '${dto.grado_id}' no existe`,
        );
      }
    }
    if (dto.docente_tutor_id) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: dto.docente_tutor_id },
      });
      if (!docente) {
        throw new BadRequestException(
          `Docente con id '${dto.docente_tutor_id}' no existe`,
        );
      }
    }
  }

  async create(dto: CreateSeccionGradoAnioDto) {
    await this.ensureFKsExist(dto);
    try {
      return await this.prisma.seccion_grado_anio.create({ data: dto as any });
    } catch (error: any) {
      if (error.code === 'P2002') {
        // Detect which unique index triggered – we rely on message
        throw new ConflictException(
          'Violación de restricción única (sección, grado, nombre o tutor por año)',
        );
      }
      throw error;
    }
  }

  async findAll() {
    return this.prisma.seccion_grado_anio.findMany({
      include: {
        anio_escolar: true,
        grado: true,
        docente: true,
      },
    });
  }

  async findOne(id: string) {
    const record = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
      include: {
        anio_escolar: true,
        grado: true,
        docente: true,
      },
    });
    if (!record) {
      throw new NotFoundException(
        `Sección grado año con id '${id}' no encontrada`,
      );
    }
    return record;
  }

  async update(id: string, dto: UpdateSeccionGradoAnioDto) {
    const existing = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Sección grado año con id '${id}' no encontrada`,
      );
    }
    await this.ensureFKsExist(dto);
    try {
      return await this.prisma.seccion_grado_anio.update({
        where: { id },
        data: dto as any,
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Violación de restricción única (sección, grado, nombre o tutor por año)',
        );
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Sección grado año con id '${id}' no encontrada`,
      );
    }
    // Check dependent tables
    const [matricula, horario, cobro] = await Promise.all([
      this.prisma.matricula.findFirst({ where: { seccion_grado_anio_id: id } }),
      this.prisma.horario.findFirst({ where: { seccion_grado_anio_id: id } }),
      this.prisma.cobro_extracurricular_seccion.findFirst({
        where: { seccion_grado_anio_id: id },
      }),
    ]);
    if (matricula) {
      throw new ConflictException(
        'No se puede eliminar: existen matrículas asociadas',
      );
    }
    if (horario) {
      throw new ConflictException(
        'No se puede eliminar: existe horario asociado',
      );
    }
    if (cobro) {
      throw new ConflictException(
        'No se puede eliminar: existen cobros extracurriculares asociados',
      );
    }
    return this.prisma.seccion_grado_anio.delete({ where: { id } });
  }
}
