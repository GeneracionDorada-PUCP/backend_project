import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PeriodoAcademicoEntity } from '../dominio/periodo-academico.entity.js';
import {
  DatosRegistroPeriodoAcademico,
  DatosActualizacionPeriodoAcademico,
  FiltroPeriodoAcademico,
  estado_periodo,
} from '../dominio/periodo-academico.types.js';

@Injectable()
export class PeriodosAcademicosService {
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
  private async obtenerAnio(id: string) {
    const anio = await this.prisma.anio_escolar.findUnique({ where: { id } });
    if (!anio) throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
    return anio;
  }

  private validarDentroDelAnio(inicio: Date, fin: Date, anio: { fecha_inicio: Date; fecha_fin: Date }): void {
    if (inicio < anio.fecha_inicio || fin > anio.fecha_fin) {
      throw new BadRequestException('Las fechas del periodo deben estar dentro del rango del año escolar');
    }
  }

  private async validarSolapamiento(anioEscolarId: string, inicio: Date, fin: Date, excluirId?: string): Promise<void> {
    const solapado = await this.prisma.periodo_academico.findFirst({
      where: {
        anio_escolar_id: anioEscolarId,
        fecha_inicio: { lt: fin },
        fecha_fin: { gt: inicio },
        ...(excluirId ? { NOT: { id: excluirId } } : {}),
      },
    });
    if (solapado) throw new ConflictException(`Las fechas se solapan con el periodo de orden ${solapado.orden}`);
  }

  private validarTransicion(actual: estado_periodo, destino: estado_periodo, anioActivo: string): void {
    if (actual === destino) return;
    const permitida =
      (actual === estado_periodo.POR_ABRIR && destino === estado_periodo.ABIERTO) ||
      (actual === estado_periodo.ABIERTO && destino === estado_periodo.CERRADO);
    if (!permitida) throw new BadRequestException(`Transición de periodo no permitida: ${actual} -> ${destino}`);
    if (destino === estado_periodo.ABIERTO && anioActivo !== 'ACTIVO') {
      throw new ConflictException('Solo se puede abrir un periodo cuando el año escolar está ACTIVO');
    }
  }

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

    const anio = await this.obtenerAnio(anioId);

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
    this.validarDentroDelAnio(inicio, fin, anio);
    await this.validarSolapamiento(anioId, inicio, fin);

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

    const estado = datos.estado ?? estado_periodo.POR_ABRIR;

    if (estado === estado_periodo.ABIERTO && anio.activo !== 'ACTIVO') {
      throw new ConflictException('Solo se puede crear un periodo ABIERTO cuando el año escolar está ACTIVO');
    }
    if (estado === estado_periodo.CERRADO) {
      throw new BadRequestException('Un periodo nuevo debe comenzar en estado POR_ABRIR');
    }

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
      await this.obtenerAnio(targetAnioId);
    }
    if (targetAnioId !== existing.anio_escolar_id) {
      throw new BadRequestException('No se puede mover un periodo a otro año escolar');
    }
    const anio = await this.obtenerAnio(existing.anio_escolar_id);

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
    if (
      datos.fechaInicio !== undefined ||
      datos.fecha_inicio !== undefined ||
      datos.fechaFin !== undefined ||
      datos.fecha_fin !== undefined
    ) {
      this.validarDentroDelAnio(inicio, fin, anio);
      await this.validarSolapamiento(existing.anio_escolar_id, inicio, fin, id);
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
    this.validarTransicion(existing.estado, nuevoEstado, anio.activo);

    // Validar solo un periodo abierto por año si pasa a ABIERTO
    if (nuevoEstado === estado_periodo.ABIERTO && existing.estado !== estado_periodo.ABIERTO) {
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
