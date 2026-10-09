import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { PeriodoAcademicoEntity } from '../dominio/periodo-academico.entity.js';
import {
  DatosRegistroPeriodoAcademico,
  DatosActualizacionPeriodoAcademico,
  FiltroPeriodoAcademico,
  estado_periodo,
} from '../dominio/periodo-academico.types.js';

@Injectable()
export class PeriodoAcademicoService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica la existencia del año escolar asociado
   */
  private async ensureAnioExists(id: string): Promise<void> {
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id },
    });
    if (!anio) {
      throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
    }
  }

  /**
   * Valida la restricción CHECK fecha_fin > fecha_inicio
   */
  private validateFechas(inicio: Date, fin: Date): void {
    if (inicio >= fin) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la fecha de inicio',
      );
    }
  }

  /**
   * Valida la restricción CHECK orden > 0
   */
  private validateOrden(orden: number): void {
    if (orden <= 0) {
      throw new BadRequestException(
        'El orden del periodo académico debe ser mayor a 0',
      );
    }
  }

  /**
   * Registra un nuevo periodo académico
   */
  async create(
    datos: DatosRegistroPeriodoAcademico,
  ): Promise<PeriodoAcademicoEntity> {
    const anioId = datos.anioEscolarId ?? datos.anio_escolar_id;
    if (!anioId) {
      throw new BadRequestException(
        'El identificador del año escolar es obligatorio',
      );
    }

    await this.ensureAnioExists(anioId);

    const inicioStr = datos.fechaInicio ?? datos.fecha_inicio;
    const finStr = datos.fechaFin ?? datos.fecha_fin;
    if (!inicioStr || !finStr) {
      throw new BadRequestException(
        'Las fechas de inicio y fin son obligatorias',
      );
    }

    const inicio = new Date(inicioStr);
    const fin = new Date(finStr);
    this.validateFechas(inicio, fin);

    this.validateOrden(datos.orden);

    // Validar UNIQUE (anio_escolar_id, orden)
    const existingOrden = await this.prisma.periodo_academico.findUnique({
      where: {
        anio_escolar_id_orden: {
          anio_escolar_id: anioId,
          orden: datos.orden,
        },
      },
    });
    if (existingOrden) {
      throw new ConflictException(
        `Ya existe un periodo con el orden ${datos.orden} para el año escolar`,
      );
    }

    const estado = datos.estado ?? estado_periodo.ABIERTO;

    // Validar índice único parcial: solo UN periodo ABIERTO por año escolar
    if (estado === estado_periodo.ABIERTO) {
      const existingAbierto = await this.prisma.periodo_academico.findFirst({
        where: {
          anio_escolar_id: anioId,
          estado: estado_periodo.ABIERTO,
        },
      });
      if (existingAbierto) {
        throw new ConflictException(
          `Ya existe un periodo académico abierto (orden ${existingAbierto.orden}) para el año escolar`,
        );
      }
    }

    try {
      const record = await this.prisma.periodo_academico.create({
        data: {
          anio_escolar_id: anioId,
          fecha_inicio: inicio,
          fecha_fin: fin,
          orden: datos.orden,
          estado,
        },
        include: {
          anio_escolar: true,
        },
      });

      return PeriodoAcademicoEntity.fromPrisma(record);
    } catch (error: any) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Restricción de unicidad violada en periodo académico',
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de periodos académicos según filtros opcionales
   */
  async findAll(
    filtro?: FiltroPeriodoAcademico,
  ): Promise<PeriodoAcademicoEntity[]> {
    const where: Prisma.periodo_academicoWhereInput = {};

    if (filtro?.anioEscolarId) {
      where.anio_escolar_id = filtro.anioEscolarId;
    }
    if (filtro?.estado) {
      where.estado = filtro.estado;
    }

    const records = await this.prisma.periodo_academico.findMany({
      where,
      include: {
        anio_escolar: true,
      },
      orderBy: [{ orden: 'asc' }],
    });

    return records.map((record) => PeriodoAcademicoEntity.fromPrisma(record));
  }

  /**
   * Obtiene un periodo académico por su identificador UUID
   */
  async findOne(id: string): Promise<PeriodoAcademicoEntity> {
    const record = await this.prisma.periodo_academico.findUnique({
      where: { id },
      include: {
        anio_escolar: true,
      },
    });

    if (!record) {
      throw new NotFoundException(
        `Periodo académico con id '${id}' no encontrado`,
      );
    }

    return PeriodoAcademicoEntity.fromPrisma(record);
  }

  /**
   * Actualiza un periodo académico existente
   */
  async update(
    id: string,
    datos: DatosActualizacionPeriodoAcademico,
  ): Promise<PeriodoAcademicoEntity> {
    const existing = await this.prisma.periodo_academico.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(
        `Periodo académico con id '${id}' no encontrado`,
      );
    }

    const targetAnioId =
      datos.anioEscolarId ?? datos.anio_escolar_id ?? existing.anio_escolar_id;

    if (datos.anioEscolarId || datos.anio_escolar_id) {
      await this.ensureAnioExists(targetAnioId);
    }

    const inicioStr =
      datos.fechaInicio ?? datos.fecha_inicio ?? existing.fecha_inicio;
    const finStr = datos.fechaFin ?? datos.fecha_fin ?? existing.fecha_fin;
    const inicio = new Date(inicioStr);
    const fin = new Date(finStr);

    if (
      datos.fechaInicio !== undefined ||
      datos.fecha_inicio !== undefined ||
      datos.fechaFin !== undefined ||
      datos.fecha_fin !== undefined
    ) {
      this.validateFechas(inicio, fin);
    }

    if (datos.orden !== undefined) {
      this.validateOrden(datos.orden);
      if (datos.orden !== existing.orden || targetAnioId !== existing.anio_escolar_id) {
        const duplicateOrden = await this.prisma.periodo_academico.findFirst({
          where: {
            anio_escolar_id: targetAnioId,
            orden: datos.orden,
            NOT: { id },
          },
        });
        if (duplicateOrden) {
          throw new ConflictException(
            `Ya existe un periodo con el orden ${datos.orden} para el año escolar`,
          );
        }
      }
    }

    const nuevoEstado = datos.estado ?? existing.estado;

    // Validar solo un periodo abierto por año si pasa a ABIERTO
    if (nuevoEstado === estado_periodo.ABIERTO) {
      const duplicateAbierto = await this.prisma.periodo_academico.findFirst({
        where: {
          anio_escolar_id: targetAnioId,
          estado: estado_periodo.ABIERTO,
          NOT: { id },
        },
      });
      if (duplicateAbierto) {
        throw new ConflictException(
          `Ya existe un periodo académico abierto (orden ${duplicateAbierto.orden}) para el año escolar`,
        );
      }
    }

    const data: Prisma.periodo_academicoUpdateInput = {};

    if (datos.anioEscolarId || datos.anio_escolar_id) {
      data.anio_escolar = { connect: { id: targetAnioId } };
    }
    if (datos.fechaInicio !== undefined || datos.fecha_inicio !== undefined) {
      data.fecha_inicio = inicio;
    }
    if (datos.fechaFin !== undefined || datos.fecha_fin !== undefined) {
      data.fecha_fin = fin;
    }
    if (datos.orden !== undefined) {
      data.orden = datos.orden;
    }
    if (datos.estado !== undefined) {
      data.estado = datos.estado;
    }

    const cierreStr = datos.fechaCierre ?? datos.fecha_cierre;
    if (cierreStr !== undefined) {
      data.fecha_cierre = cierreStr ? new Date(cierreStr) : null;
    } else if (datos.estado === estado_periodo.CERRADO && !existing.fecha_cierre) {
      data.fecha_cierre = new Date();
    } else if (datos.estado === estado_periodo.ABIERTO) {
      data.fecha_cierre = null;
    }

    try {
      const updated = await this.prisma.periodo_academico.update({
        where: { id },
        data,
        include: {
          anio_escolar: true,
        },
      });

      return PeriodoAcademicoEntity.fromPrisma(updated);
    } catch (error: any) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Restricción de unicidad violada en periodo académico',
        );
      }
      throw error;
    }
  }

  /**
   * Elimina físicamente un periodo académico previa validación de dependencias
   */
  async remove(id: string): Promise<PeriodoAcademicoEntity> {
    const existing = await this.prisma.periodo_academico.findUnique({
      where: { id },
      include: {
        anio_escolar: true,
      },
    });

    if (!existing) {
      throw new NotFoundException(
        `Periodo académico con id '${id}' no encontrado`,
      );
    }

    const entregableCount = await this.prisma.entregable.count({
      where: { periodo_academico_id: id },
    });
    if (entregableCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el periodo académico porque tiene entregables asociados',
      );
    }

    const notaCount = await this.prisma.nota_competencia_periodo.count({
      where: { periodo_academico_id: id },
    });
    if (notaCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el periodo académico porque tiene notas de competencia asociadas',
      );
    }

    await this.prisma.periodo_academico.delete({
      where: { id },
    });

    return PeriodoAcademicoEntity.fromPrisma(existing);
  }
}
