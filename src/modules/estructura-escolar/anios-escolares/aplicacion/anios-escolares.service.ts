import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { AnioEscolarEntity } from '../dominio/anio-escolar.entity.js';
import {
  DatosRegistroAnioEscolar,
  DatosActualizacionAnioEscolar,
  FiltroAnioEscolar,
  estado_anio_escolar,
} from '../dominio/anio-escolar.types.js';
import { generarPeriodosSugeridos } from '../../periodos-academicos/dominio/generar-periodos-sugeridos.js';

@Injectable()
export class AniosEscolaresService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica la existencia de las claves foráneas requeridas
   */
  private async ensureFKsExist(
    institucionId?: string,
    politicaPromocionId?: string,
  ): Promise<void> {
    if (institucionId) {
      const institucion = await this.prisma.institucion.findUnique({
        where: { id: institucionId },
      });
      if (!institucion) {
        throw new BadRequestException(`Institución con id '${institucionId}' no existe`);
      }
    }
    if (politicaPromocionId) {
      const politica = await this.prisma.politica_promocion.findUnique({
        where: { id: politicaPromocionId },
      });
      if (!politica) {
        throw new BadRequestException(
          `Política de promoción con id '${politicaPromocionId}' no existe`,
        );
      }
    }
  }

  /**
   * Valida la restricción CHECK fecha_fin > fecha_inicio
   */
  private validateDates(inicio: Date, fin: Date): void {
    if (fin <= inicio) {
      throw new BadRequestException(
        'La fecha de finalización debe ser estrictamente posterior a la fecha de inicio',
      );
    }
  }

  /**
   * Valida el rango permitido para el año calendario (2000 a 2100)
   */
  private validateAnio(anio: number): void {
    if (anio < 2000 || anio > 2100) {
      throw new BadRequestException(
        'El año escolar debe estar comprendido entre los años 2000 y 2100',
      );
    }
  }

  /**
   * Valida que no exista más de un año escolar en estado ACTIVO por institución
   */
  private async validateSingleActive(institucionId: string, excludeId?: string): Promise<void> {
    const active = await this.prisma.anio_escolar.findFirst({
      where: {
        institucion_id: institucionId,
        activo: estado_anio_escolar.ACTIVO,
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
    });
    if (active) {
      throw new ConflictException(
        `La institución ya cuenta con un año escolar en estado ACTIVO (año ${active.anio})`,
      );
    }
  }

  /**
   * Crea un nuevo año escolar validando reglas de negocio, integridad referencial y restricciones CHECK
   */
  async create(datos: DatosRegistroAnioEscolar): Promise<AnioEscolarEntity> {
    this.validateAnio(datos.anio);

    const inicio = new Date(datos.fechaInicio);
    const fin = new Date(datos.fechaFin);
    this.validateDates(inicio, fin);

    await this.ensureFKsExist(datos.institucionId, datos.politicaPromocionId);

    const estadoInicial = datos.activo ?? estado_anio_escolar.POR_ABRIR;
    if (estadoInicial === estado_anio_escolar.ACTIVO) {
      await this.validateSingleActive(datos.institucionId);
    }

    try {
      const record = await this.prisma.anio_escolar.create({
        data: {
          institucion_id: datos.institucionId,
          politica_promocion_id: datos.politicaPromocionId,
          anio: datos.anio,
          fecha_inicio: inicio,
          fecha_fin: fin,
          activo: estadoInicial,
          num_periodos: datos.numPeriodos,
          periodo_academico: {
            create: generarPeriodosSugeridos(inicio, fin, datos.numPeriodos),
          },
        },
        include: {
          institucion: true,
          politica_promocion: true,
        },
      });
      return AnioEscolarEntity.fromPrisma(record);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'Ya existe un año escolar registrado para esa institución y año calendario',
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de años escolares según criterios de filtrado
   */
  async findAll(filtro?: FiltroAnioEscolar): Promise<AnioEscolarEntity[]> {
    const where: Prisma.anio_escolarWhereInput = {};

    if (filtro?.institucionId) {
      where.institucion_id = filtro.institucionId;
    }
    if (filtro?.anio !== undefined) {
      where.anio = filtro.anio;
    }
    if (filtro?.activo) {
      where.activo = filtro.activo;
    }

    const records = await this.prisma.anio_escolar.findMany({
      where,
      include: {
        institucion: true,
        politica_promocion: true,
      },
      orderBy: { anio: 'desc' },
    });
    return records.map((record) => AnioEscolarEntity.fromPrisma(record));
  }

  /**
   * Obtiene el detalle completo de un año escolar por su identificador UUID
   */
  async findOne(id: string): Promise<AnioEscolarEntity> {
    const record = await this.prisma.anio_escolar.findUnique({
      where: { id },
      include: {
        institucion: true,
        politica_promocion: true,
      },
    });
    if (!record) {
      throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
    }
    return AnioEscolarEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de un año escolar validando coherencia y restricciones
   */
  async update(id: string, datos: DatosActualizacionAnioEscolar): Promise<AnioEscolarEntity> {
    const existing = await this.prisma.anio_escolar.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
    }

    if (datos.anio !== undefined) {
      this.validateAnio(datos.anio);
    }

    const fechaInicioEfectiva =
      datos.fechaInicio !== undefined ? new Date(datos.fechaInicio) : existing.fecha_inicio;

    const fechaFinEfectiva =
      datos.fechaFin !== undefined ? new Date(datos.fechaFin) : existing.fecha_fin;

    if (datos.fechaInicio !== undefined || datos.fechaFin !== undefined) {
      this.validateDates(fechaInicioEfectiva, fechaFinEfectiva);
    }

    await this.ensureFKsExist(datos.institucionId, datos.politicaPromocionId);

    const institucionIdEfectiva = datos.institucionId ?? existing.institucion_id;
    const activoEfectivo = datos.activo ?? existing.activo;

    if (datos.activo !== undefined && datos.activo !== existing.activo) {
      const permitida =
        (existing.activo === estado_anio_escolar.POR_ABRIR &&
          datos.activo === estado_anio_escolar.ACTIVO) ||
        (existing.activo === estado_anio_escolar.ACTIVO &&
          datos.activo === estado_anio_escolar.CERRADO);
      if (!permitida) {
        throw new BadRequestException(
          `TransiciÃ³n de aÃ±o escolar no permitida: ${existing.activo} -> ${datos.activo}`,
        );
      }
      if (datos.activo === estado_anio_escolar.CERRADO) {
        const periodoAbierto = await this.prisma.periodo_academico.findFirst({
          where: { anio_escolar_id: id, estado: 'ABIERTO' },
        });
        if (periodoAbierto) {
          throw new ConflictException(
            `No se puede cerrar el aÃ±o escolar porque el periodo ${periodoAbierto.orden} estÃ¡ ABIERTO`,
          );
        }
      }
    }

    if (
      activoEfectivo === estado_anio_escolar.ACTIVO &&
      (datos.activo === estado_anio_escolar.ACTIVO ||
        (existing.activo === estado_anio_escolar.ACTIVO &&
          datos.institucionId !== undefined &&
          datos.institucionId !== existing.institucion_id))
    ) {
      await this.validateSingleActive(institucionIdEfectiva, id);
    }

    const data: Prisma.anio_escolarUncheckedUpdateInput = {};
    if (datos.institucionId !== undefined) {
      data.institucion_id = datos.institucionId;
    }
    if (datos.politicaPromocionId !== undefined) {
      data.politica_promocion_id = datos.politicaPromocionId;
    }
    if (datos.anio !== undefined) {
      data.anio = datos.anio;
    }
    if (datos.fechaInicio !== undefined) {
      data.fecha_inicio = fechaInicioEfectiva;
    }
    if (datos.fechaFin !== undefined) {
      data.fecha_fin = fechaFinEfectiva;
    }
    if (datos.activo !== undefined) {
      data.activo = datos.activo;
    }
    if (datos.numPeriodos !== undefined) {
      data.num_periodos = datos.numPeriodos;
    }

    try {
      const updated = await this.prisma.anio_escolar.update({
        where: { id },
        data,
        include: {
          institucion: true,
          politica_promocion: true,
        },
      });
      return AnioEscolarEntity.fromPrisma(updated);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'Conflicto de unicidad: ya existe un año escolar para la institución en ese año o ya existe un año escolar activo',
        );
      }
      throw error;
    }
  }

  /**
   * Elimina un año escolar verificando que no existan entidades dependientes vinculadas
   */
  async remove(id: string): Promise<AnioEscolarEntity> {
    const existing = await this.prisma.anio_escolar.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
    }

    const relations = [
      this.prisma.configuracion_evaluacion.findFirst({
        where: { anio_escolar_id: id },
      }),
      this.prisma.configuracion_pensiones.findFirst({
        where: { anio_escolar_id: id },
      }),
      this.prisma.configuracion_horario.findFirst({
        where: { anio_escolar_id: id },
      }),
      this.prisma.matricula.findFirst({
        where: { anio_escolar_id: id },
      }),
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

    const [confEval, confPens, confHorario, mat, oblig, periodo, seccion] =
      await Promise.all(relations);

    if (confEval) {
      throw new ConflictException(
        'No se puede eliminar el año escolar: existen configuraciones de evaluación asociadas',
      );
    }
    if (confPens) {
      throw new ConflictException(
        'No se puede eliminar el año escolar: existen configuraciones de pensiones asociadas',
      );
    }
    if (confHorario) {
      throw new ConflictException(
        'No se puede eliminar el año escolar: existen configuraciones de horario asociadas',
      );
    }
    if (mat) {
      throw new ConflictException(
        'No se puede eliminar el año escolar: existen matrículas asociadas',
      );
    }
    if (oblig) {
      throw new ConflictException(
        'No se puede eliminar el año escolar: existen obligaciones de pago asociadas',
      );
    }
    if (periodo) {
      throw new ConflictException(
        'No se puede eliminar el año escolar: existen periodos académicos asociados',
      );
    }
    if (seccion) {
      throw new ConflictException(
        'No se puede eliminar el año escolar: existen secciones/grado/año asociadas',
      );
    }

    const deleted = await this.prisma.anio_escolar.delete({
      where: { id },
      include: {
        institucion: true,
        politica_promocion: true,
      },
    });
    return AnioEscolarEntity.fromPrisma(deleted);
  }
}
