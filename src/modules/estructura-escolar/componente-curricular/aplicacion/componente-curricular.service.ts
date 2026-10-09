import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { ComponenteCurricularEntity } from '../dominio/componente-curricular.entity.js';
import {
  DatosRegistroComponenteCurricular,
  DatosActualizacionComponenteCurricular,
  FiltroComponenteCurricular,
} from '../dominio/componente-curricular.types.js';

@Injectable()
export class ComponenteCurricularService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica que el área curricular exista y no esté eliminada lógicamente
   */
  private async ensureAreaExists(id: string): Promise<void> {
    const area = await this.prisma.area_curricular.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
      },
    });
    if (!area) {
      throw new BadRequestException(
        `Área curricular con id '${id}' no existe o ha sido eliminada`,
      );
    }
  }

  /**
   * Valida la restricción CHECK horas_semanas > 0
   */
  private validateHoras(horas: number): void {
    if (horas <= 0) {
      throw new BadRequestException(
        'El número de horas semanales debe ser mayor a 0',
      );
    }
  }

  /**
   * Registra un nuevo componente curricular
   */
  async create(
    datos: DatosRegistroComponenteCurricular,
  ): Promise<ComponenteCurricularEntity> {
    const areaId = datos.areaCurricularId ?? datos.area_curricular_id;
    if (!areaId) {
      throw new BadRequestException(
        'El identificador del área curricular es obligatorio',
      );
    }

    const horas = datos.horasSemanas ?? datos.horas_semanas;
    if (horas === undefined || horas === null) {
      throw new BadRequestException(
        'El número de horas semanales es obligatorio',
      );
    }
    this.validateHoras(horas);

    await this.ensureAreaExists(areaId);

    const record = await this.prisma.componente_curricular.create({
      data: {
        area_curricular_id: areaId,
        nombre: datos.nombre,
        codigo: datos.codigo,
        horas_semanas: horas,
        descripcion: datos.descripcion,
      },
      include: {
        area_curricular: true,
      },
    });

    return ComponenteCurricularEntity.fromPrisma(record);
  }

  /**
   * Obtiene la lista de componentes curriculares según filtros opcionales
   */
  async findAll(
    filtro?: FiltroComponenteCurricular,
  ): Promise<ComponenteCurricularEntity[]> {
    const where: Prisma.componente_curricularWhereInput = {};

    if (filtro?.areaCurricularId) {
      where.area_curricular_id = filtro.areaCurricularId;
    }

    if (filtro?.buscar && filtro.buscar.trim().length > 0) {
      const texto = filtro.buscar.trim();
      where.OR = [
        { nombre: { contains: texto, mode: 'insensitive' } },
        { codigo: { contains: texto, mode: 'insensitive' } },
        { descripcion: { contains: texto, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.componente_curricular.findMany({
      where,
      include: {
        area_curricular: true,
      },
      orderBy: [{ codigo: 'asc' }, { nombre: 'asc' }],
    });

    return records.map((record) =>
      ComponenteCurricularEntity.fromPrisma(record),
    );
  }

  /**
   * Obtiene un componente curricular por su identificador UUID
   */
  async findOne(id: string): Promise<ComponenteCurricularEntity> {
    const record = await this.prisma.componente_curricular.findUnique({
      where: { id },
      include: {
        area_curricular: true,
      },
    });

    if (!record) {
      throw new NotFoundException(
        `Componente curricular con id '${id}' no encontrado`,
      );
    }

    return ComponenteCurricularEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de un componente curricular
   */
  async update(
    id: string,
    datos: DatosActualizacionComponenteCurricular,
  ): Promise<ComponenteCurricularEntity> {
    const existing = await this.prisma.componente_curricular.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(
        `Componente curricular con id '${id}' no encontrado`,
      );
    }

    const areaId = datos.areaCurricularId ?? datos.area_curricular_id;
    if (areaId) {
      await this.ensureAreaExists(areaId);
    }

    const horas = datos.horasSemanas ?? datos.horas_semanas;
    if (horas !== undefined) {
      this.validateHoras(horas);
    }

    const data: Prisma.componente_curricularUpdateInput = {};
    if (areaId) {
      data.area_curricular = { connect: { id: areaId } };
    }
    if (datos.nombre !== undefined) data.nombre = datos.nombre;
    if (datos.codigo !== undefined) data.codigo = datos.codigo;
    if (horas !== undefined) data.horas_semanas = horas;
    if (datos.descripcion !== undefined) data.descripcion = datos.descripcion;

    const updated = await this.prisma.componente_curricular.update({
      where: { id },
      data,
      include: {
        area_curricular: true,
      },
    });

    return ComponenteCurricularEntity.fromPrisma(updated);
  }

  /**
   * Elimina físicamente un componente curricular previa validación de dependencias
   */
  async remove(id: string): Promise<ComponenteCurricularEntity> {
    const existing = await this.prisma.componente_curricular.findUnique({
      where: { id },
      include: {
        area_curricular: true,
      },
    });

    if (!existing) {
      throw new NotFoundException(
        `Componente curricular con id '${id}' no encontrado`,
      );
    }

    const [docentesCount, gradosCount, asignacionesCount] =
      await Promise.all([
        this.prisma.docente_componente.count({
          where: { componente_curricular_id: id },
        }),
        this.prisma.componente_grado.count({
          where: { componente_curricular_id: id },
        }),
        this.prisma.asignacion_curso.count({
          where: { componente_curricular_id: id },
        }),
      ]);

    if (docentesCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el componente curricular porque tiene docentes asignados',
      );
    }
    if (gradosCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el componente curricular porque está asignado a grados escolares',
      );
    }
    if (asignacionesCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el componente curricular porque tiene asignaciones de curso asociadas',
      );
    }

    await this.prisma.componente_curricular.delete({
      where: { id },
    });

    return ComponenteCurricularEntity.fromPrisma(existing);
  }
}
