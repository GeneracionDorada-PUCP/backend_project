import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateAnioEscolarDto } from './dto/create-anio-escolar.dto.js';
import { UpdateAnioEscolarDto } from './dto/update-anio-escolar.dto.js';

@Injectable()
export class AnioEscolarService {
  constructor(private readonly prisma: PrismaService) {}

  /** Verify FK existence */
  private async ensureFKsExist(dto: Partial<CreateAnioEscolarDto>) {
    if (dto.institucion_id) {
      const institucion = await this.prisma.institucion.findUnique({
        where: { id: dto.institucion_id },
      });
      if (!institucion) {
        throw new BadRequestException(
          `Institución con id '\${dto.institucion_id}' no existe`,
        );
      }
    }
    if (dto.politica_promocion_id) {
      const politica = await this.prisma.politica_promocion.findUnique({
        where: { id: dto.politica_promocion_id },
      });
      if (!politica) {
        throw new BadRequestException(
          `Política de promoción con id '\${dto.politica_promocion_id}' no existe`,
        );
      }
    }
  }

  async create(dto: CreateAnioEscolarDto) {
    await this.ensureFKsExist(dto);
    try {
      return await this.prisma.anio_escolar.create({
        data: {
          institucion_id: dto.institucion_id,
          politica_promocion_id: dto.politica_promocion_id,
          anio: dto.anio,
          fecha_inicio: new Date(dto.fecha_inicio),
          fecha_fin: new Date(dto.fecha_fin),
          activo: dto.activo,
          num_periodos: dto.num_periodos,
        },
      });
    } catch (error: any) {
      // Unique constraint violation
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Ya existe un año escolar para la institución en ese año',
        );
      }
      throw error;
    }
  }

  async findAll() {
    return this.prisma.anio_escolar.findMany({
      include: {
        institucion: true,
        politica_promocion: true,
        // omit large collections unless required
      },
    });
  }

  async findOne(id: string) {
    const record = await this.prisma.anio_escolar.findUnique({
      where: { id },
      include: {
        institucion: true,
        politica_promocion: true,
        configuracion_evaluacion: true,
        configuracion_pensiones: true,
        matricula: true,
        obligacion_pago: true,
        periodo_academico: true,
        seccion_grado_anio: true,
      },
    });
    if (!record) {
      throw new NotFoundException(`Año escolar con id '\${id}' no encontrado`);
    }
    return record;
  }

  async update(id: string, dto: UpdateAnioEscolarDto) {
    const existing = await this.prisma.anio_escolar.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Año escolar con id '\${id}' no encontrado`);
    }
    await this.ensureFKsExist(dto);
    try {
      return await this.prisma.anio_escolar.update({
        where: { id },
        data: { ...(dto as any) },
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Violación de restricción única: combinación institución-anio ya existe',
        );
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.anio_escolar.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Año escolar con id '\${id}' no encontrado`);
    }
    // Check dependent tables
    const relations = [
      this.prisma.configuracion_evaluacion.findFirst({
        where: { anio_escolar_id: id },
      }),
      this.prisma.configuracion_pensiones.findFirst({
        where: { anio_escolar_id: id },
      }),
      this.prisma.matricula.findFirst({ where: { anio_escolar_id: id } }),
      this.prisma.obligacion_pago.findFirst({
        where: { anio_escolar_id: id },
      }),
      this.prisma.periodo_academico.findFirst({
        where: { anio_escolar_id: id },
      }),
      this.prisma.seccion_grado_anio.findFirst({
        where: { anio_escolar_id: id },
      }),
    ];
    const [confEval, confPens, mat, oblig, periodo, seccion] =
      await Promise.all(relations);
    if (confEval) {
      throw new ConflictException(
        'No se puede eliminar: existen configuraciones de evaluación asociadas',
      );
    }
    if (confPens) {
      throw new ConflictException(
        'No se puede eliminar: existen configuraciones de pensiones asociadas',
      );
    }
    if (mat) {
      throw new ConflictException(
        'No se puede eliminar: existen matrículas asociadas',
      );
    }
    if (oblig) {
      throw new ConflictException(
        'No se puede eliminar: existen obligaciones de pago asociadas',
      );
    }
    if (periodo) {
      throw new ConflictException(
        'No se puede eliminar: existen periodos académicos asociados',
      );
    }
    if (seccion) {
      throw new ConflictException(
        'No se puede eliminar: existen secciones/grado/año asociadas',
      );
    }
    return this.prisma.anio_escolar.delete({ where: { id } });
  }
}
