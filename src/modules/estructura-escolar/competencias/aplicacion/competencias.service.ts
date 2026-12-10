import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CompetenciaEntity } from '../dominio/competencia.entity.js';
import {
  DatosRegistroCompetencia,
  DatosActualizacionCompetencia,
  FiltroCompetencia,
} from '../dominio/competencia.types.js';
import { competenciaAplicaAGrado } from '../../competencias-exigibles/dominio/correspondencia-grado-ciclo.js';

@Injectable()
export class CompetenciasService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica que el área curricular exista y no haya sido eliminada lógicamente
   */
  private async ensureAreaExists(id: string): Promise<void> {
    const area = await this.prisma.area_curricular.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });
    if (!area) {
      throw new BadRequestException(`Área curricular con id '${id}' no existe o ha sido eliminada`);
    }
  }

  /** Sincroniza una competencia con los componentes-grado del mismo área que coincidan con su ciclo. */
  private async sincronizarConComponentes(
    competenciaId: string,
    areaId: string,
    ciclo: string,
    limpiarPrevias: boolean,
  ): Promise<void> {
    if (limpiarPrevias) {
      await this.prisma.componente_grado_competencia.deleteMany({
        where: { competencia_id: competenciaId },
      });
    }
    const ofertas = await this.prisma.componente_grado.findMany({
      where: {
        componente_curricular: {
          area_curricular_id: areaId,
          fecha_eliminacion: null,
        },
      },
      select: {
        componente_curricular_id: true,
        grado_id: true,
        grado: { select: { nombre: true, edad_inferior: true } },
      },
    });
    const asociaciones = ofertas
      .filter((oferta) => competenciaAplicaAGrado(ciclo, oferta.grado))
      .map((oferta) => ({
        componente_curricular_id: oferta.componente_curricular_id,
        grado_id: oferta.grado_id,
        competencia_id: competenciaId,
        ciclo_aplicable: ciclo,
      }));
    if (asociaciones.length > 0) {
      await this.prisma.componente_grado_competencia.createMany({
        data: asociaciones,
        skipDuplicates: true,
      });
    }
  }

  /**
   * Registra una nueva competencia curricular
   */
  async create(datos: DatosRegistroCompetencia): Promise<CompetenciaEntity> {
    const areaId = datos.areaCurricularId ?? datos.area_curricular_id;
    if (!areaId) {
      throw new BadRequestException('El identificador del área curricular es obligatorio');
    }

    await this.ensureAreaExists(areaId);

    const record = await this.prisma.competencia.create({
      data: {
        area_curricular_id: areaId,
        nombre: datos.nombre,
        descripcion: datos.descripcion,
        ciclo: datos.ciclo,
      },
      include: {
        area_curricular: true,
      },
    });

    await this.sincronizarConComponentes(record.id, record.area_curricular_id, record.ciclo, false);

    return CompetenciaEntity.fromPrisma(record);
  }

  /**
   * Obtiene la lista de competencias activas con filtros opcionales
   */
  async findAll(filtro?: FiltroCompetencia): Promise<CompetenciaEntity[]> {
    const where: Prisma.competenciaWhereInput = {
      fecha_eliminacion: null,
    };

    if (filtro?.areaCurricularId) {
      where.area_curricular_id = filtro.areaCurricularId;
    }

    if (filtro?.ciclo) {
      where.ciclo = { equals: filtro.ciclo, mode: 'insensitive' };
    }

    if (filtro?.buscar && filtro.buscar.trim().length > 0) {
      const texto = filtro.buscar.trim();
      where.OR = [
        { nombre: { contains: texto, mode: 'insensitive' } },
        { descripcion: { contains: texto, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.competencia.findMany({
      where,
      include: {
        area_curricular: true,
      },
      orderBy: [{ ciclo: 'asc' }, { nombre: 'asc' }],
    });

    return records.map((record) => CompetenciaEntity.fromPrisma(record));
  }

  /**
   * Obtiene una competencia por su identificador UUID
   */
  async findOne(id: string): Promise<CompetenciaEntity> {
    const record = await this.prisma.competencia.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
      include: {
        area_curricular: true,
      },
    });

    if (!record) {
      throw new NotFoundException(`Competencia con id '${id}' no encontrada`);
    }

    await this.sincronizarConComponentes(record.id, record.area_curricular_id, record.ciclo, false);

    return CompetenciaEntity.fromPrisma(record);
  }

  /**
   * Actualiza una competencia curricular existente
   */
  async update(id: string, datos: DatosActualizacionCompetencia): Promise<CompetenciaEntity> {
    const existing = await this.prisma.competencia.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Competencia con id '${id}' no encontrada`);
    }

    const areaId = datos.areaCurricularId ?? datos.area_curricular_id;
    if (areaId) {
      await this.ensureAreaExists(areaId);
    }

    const data: Prisma.competenciaUpdateInput = {};
    if (areaId) {
      data.area_curricular = { connect: { id: areaId } };
    }
    if (datos.nombre !== undefined) {
      data.nombre = datos.nombre;
    }
    if (datos.descripcion !== undefined) {
      data.descripcion = datos.descripcion;
    }
    if (datos.ciclo !== undefined) {
      data.ciclo = datos.ciclo;
    }

    const updated = await this.prisma.competencia.update({
      where: { id },
      data,
      include: {
        area_curricular: true,
      },
    });

    if (areaId !== undefined || datos.ciclo !== undefined) {
      await this.sincronizarConComponentes(updated.id, updated.area_curricular_id, updated.ciclo, true);
    }

    return CompetenciaEntity.fromPrisma(updated);
  }

  /**
   * Realiza un borrado lógico (soft-delete) estableciendo fecha_eliminacion
   */
  async remove(id: string): Promise<CompetenciaEntity> {
    const existing = await this.prisma.competencia.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Competencia con id '${id}' no encontrada`);
    }

    const updated = await this.prisma.competencia.update({
      where: { id },
      data: {
        fecha_eliminacion: new Date(),
      },
      include: {
        area_curricular: true,
      },
    });

    return CompetenciaEntity.fromPrisma(updated);
  }
}
