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

  /** Impide mover fechas cuando el periodo ya tiene información académica dependiente. */
  private async validarDependenciasPeriodo(
    cliente: PrismaService | Prisma.TransactionClient,
    periodoId: string,
  ): Promise<void> {
    const [entregables, notas] = await Promise.all([
      cliente.entregable.count({ where: { periodo_academico_id: periodoId } }),
      cliente.nota_competencia_periodo.count({ where: { periodo_academico_id: periodoId } }),
    ]);
    if (entregables > 0 || notas > 0) {
      throw new ConflictException(
        'No se puede modificar el periodo académico porque tiene entregables o calificaciones asociadas',
      );
    }
  }

  /** Convierte una fecha académica al instante de cierre de ese día en la zona horaria de Perú. */
  private fechaCierreAlFinalDelDia(fecha: Date): Date {
    const fechaDia = fecha.toISOString().slice(0, 10);
    return new Date(`${fechaDia}T23:59:59-05:00`);
  }

  /** Guarda el calendario completo de periodos respetando modalidad, límites y orden del año. */
  async configurar(
    anioEscolarId: string,
    periodos: { orden: number; fechaInicio: string; fechaFin: string }[],
  ): Promise<PeriodoAcademicoEntity[]> {
    const anio = await this.prisma.anio_escolar.findUnique({ where: { id: anioEscolarId } });
    if (!anio) {
      throw new NotFoundException(`Año escolar con id '${anioEscolarId}' no encontrado`);
    }
    if (anio.activo === 'CERRADO') {
      throw new BadRequestException('No se puede editar el calendario de un año escolar cerrado');
    }

    const cantidadPorModalidad = { BIMESTRE: 4, TRIMESTRE: 3, SEMESTRE: 2 } as const;
    const cantidadEsperada = cantidadPorModalidad[anio.num_periodos];
    if (periodos.length !== cantidadEsperada) {
      throw new BadRequestException(
        `La modalidad ${anio.num_periodos} requiere ${cantidadEsperada} periodos`,
      );
    }

    const fechaIso = (fecha: Date | string) =>
      fecha instanceof Date ? fecha.toISOString().slice(0, 10) : fecha.slice(0, 10);
    const fechaLimiteInicio = new Date(`${fechaIso(anio.fecha_inicio)}T00:00:00.000Z`);
    const fechaLimiteFin = new Date(`${fechaIso(anio.fecha_fin)}T00:00:00.000Z`);
    const normalizados = [...periodos]
      .sort((a, b) => a.orden - b.orden)
      .map((periodo, indice) => {
        if (periodo.orden !== indice + 1) {
          throw new BadRequestException('El orden de los periodos debe ser correlativo');
        }
        const inicio = new Date(`${periodo.fechaInicio}T00:00:00.000Z`);
        const fin = new Date(`${periodo.fechaFin}T00:00:00.000Z`);
        if (inicio >= fin) {
          throw new BadRequestException(
            `La fecha de fin del periodo ${periodo.orden} debe ser posterior al inicio`,
          );
        }
        if (inicio < fechaLimiteInicio || fin > fechaLimiteFin) {
          throw new BadRequestException(
            `Las fechas del periodo ${periodo.orden} deben estar dentro del año escolar`,
          );
        }
        return { orden: periodo.orden, inicio, fin };
      });
    for (let i = 1; i < normalizados.length; i += 1) {
      if (normalizados[i].inicio <= normalizados[i - 1].fin) {
        throw new BadRequestException(
          'Los periodos no pueden superponerse y deben respetar su orden cronológico',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const existentes = await tx.periodo_academico.findMany({
        where: { anio_escolar_id: anioEscolarId },
        orderBy: { orden: 'asc' },
      });
      if (existentes.length > cantidadEsperada) {
        throw new ConflictException(
          'El año tiene más periodos que los permitidos por su modalidad; revise los datos existentes',
        );
      }
      for (const actual of existentes) {
        const propuesto = normalizados.find((periodo) => periodo.orden === actual.orden);
        const cambiaFechas =
          propuesto &&
          (actual.fecha_inicio.getTime() !== propuesto.inicio.getTime() ||
            actual.fecha_fin.getTime() !== propuesto.fin.getTime());
        if (cambiaFechas) {
          await this.validarDependenciasPeriodo(tx, actual.id);
        }
      }

      const esAnioPorAbrir = anio.activo === 'POR_ABRIR';
      const hoy = new Date();
      hoy.setUTCHours(0, 0, 0, 0);
      const configurados = [];
      for (const periodo of normalizados) {
        const actual = existentes.find((item) => item.orden === periodo.orden);
        let estado: estado_periodo;
        let fechaCierre: Date | null = null;

        if (esAnioPorAbrir) {
          estado = estado_periodo.POR_ABRIR;
          fechaCierre = null;
        } else if (actual?.estado === estado_periodo.CERRADO) {
          estado = estado_periodo.CERRADO;
          fechaCierre = actual.fecha_cierre ?? this.fechaCierreAlFinalDelDia(periodo.fin);
        } else if (actual?.estado === estado_periodo.ABIERTO) {
          estado = estado_periodo.ABIERTO;
          fechaCierre = null;
        } else {
          // Año ACTIVO: periodos nuevos o en estado POR_ABRIR
          if (hoy < periodo.inicio) {
            estado = estado_periodo.POR_ABRIR;
            fechaCierre = null;
          } else if (hoy >= periodo.inicio && hoy <= periodo.fin) {
            const hayOtroAbierto = existentes.some(
              (item) => item.orden !== periodo.orden && item.estado === estado_periodo.ABIERTO,
            );
            estado = hayOtroAbierto ? estado_periodo.POR_ABRIR : estado_periodo.ABIERTO;
            fechaCierre = null;
          } else {
            estado = estado_periodo.CERRADO;
            fechaCierre = this.fechaCierreAlFinalDelDia(periodo.fin);
          }
        }

        if (actual?.estado === estado_periodo.CERRADO && estado === estado_periodo.ABIERTO) {
          throw new ConflictException('Un periodo CERRADO no se puede reabrir');
        }
        const data = {
          fecha_inicio: periodo.inicio,
          fecha_fin: periodo.fin,
          estado,
          fecha_cierre: fechaCierre,
        };
        const record = actual
          ? await tx.periodo_academico.update({
              where: { id: actual.id },
              data,
              include: { anio_escolar: true },
            })
          : await tx.periodo_academico.create({
              data: { anio_escolar_id: anioEscolarId, orden: periodo.orden, ...data },
              include: { anio_escolar: true },
            });
        configurados.push(PeriodoAcademicoEntity.fromPrisma(record));
      }
      return configurados;
    });
  }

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
      throw new BadRequestException('La fecha de fin debe ser posterior a la fecha de inicio');
    }
  }

  /**
   * Valida la restricción CHECK orden > 0
   */
  private validateOrden(orden: number): void {
    if (orden <= 0) {
      throw new BadRequestException('El orden del periodo académico debe ser mayor a 0');
    }
  }

  /**
   * Registra un nuevo periodo académico
   */
  async create(datos: DatosRegistroPeriodoAcademico): Promise<PeriodoAcademicoEntity> {
    const anioId = datos.anioEscolarId ?? datos.anio_escolar_id;
    if (!anioId) {
      throw new BadRequestException('El identificador del año escolar es obligatorio');
    }

    await this.ensureAnioExists(anioId);

    const inicioStr = datos.fechaInicio ?? datos.fecha_inicio;
    const finStr = datos.fechaFin ?? datos.fecha_fin;
    if (!inicioStr || !finStr) {
      throw new BadRequestException('Las fechas de inicio y fin son obligatorias');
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

    const estado = datos.estado ?? estado_periodo.POR_ABRIR;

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
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Restricción de unicidad violada en periodo académico');
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de periodos académicos según filtros opcionales
   */
  async findAll(filtro?: FiltroPeriodoAcademico): Promise<PeriodoAcademicoEntity[]> {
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
      throw new NotFoundException(`Periodo académico con id '${id}' no encontrado`);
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
      throw new NotFoundException(`Periodo académico con id '${id}' no encontrado`);
    }

    if (existing.estado === estado_periodo.CERRADO && datos.estado === estado_periodo.ABIERTO) {
      throw new ConflictException('Un periodo CERRADO no se puede reabrir');
    }

    const targetAnioId = datos.anioEscolarId ?? datos.anio_escolar_id ?? existing.anio_escolar_id;

    if (datos.anioEscolarId || datos.anio_escolar_id) {
      await this.ensureAnioExists(targetAnioId);
    }

    const inicioStr = datos.fechaInicio ?? datos.fecha_inicio ?? existing.fecha_inicio;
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
      if (
        inicio.getTime() !== existing.fecha_inicio.getTime() ||
        fin.getTime() !== existing.fecha_fin.getTime()
      ) {
        await this.validarDependenciasPeriodo(this.prisma, id);
      }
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
      if (existing.estado === estado_periodo.CERRADO) {
        data.fecha_cierre = this.fechaCierreAlFinalDelDia(fin);
      }
    }
    if (datos.orden !== undefined) {
      data.orden = datos.orden;
    }
    if (datos.estado !== undefined) {
      data.estado = datos.estado;
    }

    const cierreStr = datos.fechaCierre ?? datos.fecha_cierre;
    if (cierreStr !== undefined && datos.fechaFin === undefined && datos.fecha_fin === undefined) {
      data.fecha_cierre = cierreStr ? new Date(cierreStr) : null;
    } else if (
      cierreStr === undefined &&
      datos.fechaFin === undefined &&
      datos.fecha_fin === undefined &&
      datos.estado === estado_periodo.CERRADO &&
      !existing.fecha_cierre
    ) {
      data.fecha_cierre = new Date();
    } else if (
      cierreStr === undefined &&
      datos.fechaFin === undefined &&
      datos.fecha_fin === undefined &&
      datos.estado === estado_periodo.ABIERTO
    ) {
      data.fecha_cierre = null;
    }

    try {
      const updated =
        datos.estado === estado_periodo.ABIERTO
          ? await this.actualizarSinReabrir(id, data)
          : await this.prisma.periodo_academico.update({
              where: { id },
              data,
              include: { anio_escolar: true },
            });

      return PeriodoAcademicoEntity.fromPrisma(updated);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Restricción de unicidad violada en periodo académico');
      }
      throw error;
    }
  }

  /** Conditional update closes the race with the Director's concurrent period closure. */
  private async actualizarSinReabrir(id: string, data: Prisma.periodo_academicoUpdateInput) {
    const actualizacion = await this.prisma.periodo_academico.updateMany({
      where: { id, estado: { not: estado_periodo.CERRADO } },
      data,
    });
    if (actualizacion.count === 0) {
      throw new ConflictException('Un periodo CERRADO no se puede reabrir');
    }
    const updated = await this.prisma.periodo_academico.findUnique({
      where: { id },
      include: { anio_escolar: true },
    });
    if (!updated) {
      throw new NotFoundException(`Periodo académico con id '${id}' no encontrado`);
    }
    return updated;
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
      throw new NotFoundException(`Periodo académico con id '${id}' no encontrado`);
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
