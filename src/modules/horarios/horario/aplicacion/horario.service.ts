import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { HorarioEntity } from '../dominio/horario.entity.js';
import {
  DatosRegistroHorario,
  DatosActualizacionHorario,
  FiltroHorario,
  estado_horario,
} from '../dominio/horario.types.js';

@Injectable()
export class HorarioService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica la existencia de la sección grado año
   */
  private async ensureSeccionExists(id: string): Promise<void> {
    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
    });
    if (!seccion) {
      throw new NotFoundException(
        `Sección grado año con id '${id}' no existe`,
      );
    }
  }

  /**
   * Verifica la existencia de la cuenta de usuario aprobador
   */
  private async ensureAprobadorExists(id?: string | null): Promise<void> {
    if (!id) return;
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id },
    });
    if (!cuenta) {
      throw new NotFoundException(
        `Cuenta de usuario con id '${id}' no existe`,
      );
    }
  }

  /**
   * Valida las reglas de negocio de estado y fecha de publicación
   */
  private validateBusinessRules(
    estado?: estado_horario,
    fechaPublicacion?: Date | string | null,
  ): void {
    if (estado === estado_horario.PUBLICADO) {
      if (!fechaPublicacion) {
        throw new BadRequestException(
          'fecha_publicacion es requerida cuando estado = PUBLICADO',
        );
      }
    } else if (estado === estado_horario.BORRADOR) {
      if (fechaPublicacion) {
        throw new BadRequestException(
          'fecha_publicacion debe ser null cuando estado = BORRADOR',
        );
      }
    }
  }

  /**
   * Registra un nuevo horario escolar
   */
  async create(datos: DatosRegistroHorario): Promise<HorarioEntity> {
    const seccionId =
      datos.seccionGradoAnioId ?? datos.seccion_grado_anio_id;
    const aprobadoPorId =
      datos.aprobadoPorId !== undefined
        ? datos.aprobadoPorId
        : datos.aprobado_por_id;
    const estado = datos.estado ?? estado_horario.BORRADOR;
    let fechaPublicacion =
      datos.fechaPublicacion !== undefined
        ? datos.fechaPublicacion
        : datos.fecha_publicacion;

    if (!seccionId) {
      throw new BadRequestException(
        'El ID de la sección grado año es obligatorio',
      );
    }

    if (estado === estado_horario.PUBLICADO && !fechaPublicacion) {
      fechaPublicacion = new Date();
    }

    this.validateBusinessRules(estado, fechaPublicacion);
    await this.ensureSeccionExists(seccionId);
    await this.ensureAprobadorExists(aprobadoPorId);

    try {
      const record = await this.prisma.horario.create({
        data: {
          seccion_grado_anio_id: seccionId,
          aprobado_por_id: aprobadoPorId,
          estado,
          fecha_publicacion: fechaPublicacion
            ? new Date(fechaPublicacion)
            : null,
        },
        include: {
          seccion_grado_anio: true,
        },
      });

      return HorarioEntity.fromPrisma(record);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Ya existe un horario registrado para la sección indicada',
        );
      }
      throw err;
    }
  }

  /**
   * Obtiene la lista de horarios registrados
   */
  async findAll(filtro?: FiltroHorario): Promise<HorarioEntity[]> {
    const where: Prisma.horarioWhereInput = {};

    if (filtro?.seccionGradoAnioId) {
      where.seccion_grado_anio_id = filtro.seccionGradoAnioId;
    }
    if (filtro?.estado) {
      where.estado = filtro.estado;
    }

    const records = await this.prisma.horario.findMany({
      where,
      include: {
        seccion_grado_anio: true,
      },
    });

    return records.map((record) => HorarioEntity.fromPrisma(record));
  }

  /**
   * Obtiene un horario por su identificador único
   */
  async findOne(id: string): Promise<HorarioEntity> {
    const record = await this.prisma.horario.findUnique({
      where: { id },
      include: {
        seccion_grado_anio: true,
      },
    });

    if (!record) {
      throw new NotFoundException(`Horario con id '${id}' no encontrado`);
    }

    return HorarioEntity.fromPrisma(record);
  }

  /**
   * Obtiene el horario correspondiente a una sección
   */
  async findBySeccion(seccionId: string): Promise<HorarioEntity> {
    const record = await this.prisma.horario.findUnique({
      where: { seccion_grado_anio_id: seccionId },
      include: {
        seccion_grado_anio: true,
      },
    });

    if (!record) {
      throw new NotFoundException(
        `Horario para la sección con id '${seccionId}' no encontrado`,
      );
    }

    return HorarioEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de un horario escolar existente
   */
  async update(
    id: string,
    datos: DatosActualizacionHorario,
  ): Promise<HorarioEntity> {
    const existing = await this.prisma.horario.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Horario con id '${id}' no encontrado`);
    }

    const seccionId =
      datos.seccionGradoAnioId ?? datos.seccion_grado_anio_id;
    const aprobadoPorId =
      datos.aprobadoPorId !== undefined
        ? datos.aprobadoPorId
        : datos.aprobado_por_id;
    const estado = datos.estado ?? existing.estado;
    const fechaPublicacion =
      datos.fechaPublicacion !== undefined
        ? datos.fechaPublicacion
        : datos.fecha_publicacion !== undefined
          ? datos.fecha_publicacion
          : existing.fecha_publicacion;

    if (seccionId && seccionId !== existing.seccion_grado_anio_id) {
      await this.ensureSeccionExists(seccionId);
    }
    if (aprobadoPorId && aprobadoPorId !== existing.aprobado_por_id) {
      await this.ensureAprobadorExists(aprobadoPorId);
    }

    this.validateBusinessRules(estado, fechaPublicacion);

    try {
      const record = await this.prisma.horario.update({
        where: { id },
        data: {
          seccion_grado_anio_id: seccionId,
          aprobado_por_id: aprobadoPorId,
          estado,
          fecha_publicacion: fechaPublicacion
            ? new Date(fechaPublicacion)
            : null,
        },
        include: {
          seccion_grado_anio: true,
        },
      });

      return HorarioEntity.fromPrisma(record);
    } catch (err: any) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Violación de restricción única: la sección ya tiene un horario asignado',
        );
      }
      throw err;
    }
  }

  /**
   * Elimina un horario si no posee asignaciones de curso asociadas
   */
  async remove(id: string): Promise<HorarioEntity> {
    const existing = await this.findOne(id);

    const asignacion = await this.prisma.asignacion_curso.findFirst({
      where: { horario_id: id },
    });
    if (asignacion) {
      throw new ConflictException(
        'No se puede eliminar: existen asignaciones de curso asociadas al horario',
      );
    }

    await this.prisma.horario.delete({ where: { id } });

    return existing;
  }
}
