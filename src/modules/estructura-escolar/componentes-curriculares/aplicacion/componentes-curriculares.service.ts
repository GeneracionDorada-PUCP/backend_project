import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ComponenteCurricularEntity } from '../dominio/componente-curricular.entity.js';
import {
  DatosRegistroComponenteCurricular,
  DatosActualizacionComponenteCurricular,
  FiltroComponenteCurricular,
} from '../dominio/componente-curricular.types.js';

/** Relaciones que se cargan siempre para armar la respuesta del componente. */
const INCLUDE_COMPONENTE = {
  area_curricular: {
    include: {
      competencia: {
        where: { fecha_eliminacion: null },
        orderBy: { nombre: 'asc' },
      },
    },
  },
  componente_grado: { include: { grado: true } },
} satisfies Prisma.componente_curricularInclude;

/**
 * @description Casos de uso de AC-H22: registro individual de los componentes curriculares
 * propios de la institución, con horas semanales obligatorias y área curricular opcional.
 */
@Injectable()
export class ComponentesCurricularesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifica que el área curricular exista y no esté eliminada lógicamente
   */
  private async ensureAreaExists(id: string): Promise<void> {
    const area = await this.prisma.area_curricular.findFirst({
      where: { id, fecha_eliminacion: null },
    });
    if (!area) {
      throw new BadRequestException(
        `El área curricular '${id}' no existe o ha sido eliminada`,
      );
    }
  }

  /**
   * Normaliza el código interno: sin espacios sobrantes y en mayúsculas, para que la
   * unicidad no dependa de cómo lo escriba cada persona.
   */
  private normalizarCodigo(codigo: string): string {
    return codigo.trim().toUpperCase();
  }

  /** Traduce la restricción única de la BD a un conflicto legible para la API. */
  private lanzarSiCodigoDuplicado(error: unknown, codigo: string): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        `El código interno '${codigo}' ya está registrado en otro componente curricular`,
      );
    }
    throw error;
  }

  /**
   * Registra un nuevo componente curricular con sus horas pedagógicas semanales
   */
  async create(
    datos: DatosRegistroComponenteCurricular,
  ): Promise<ComponenteCurricularEntity> {
    const codigo = this.normalizarCodigo(datos.codigo);
    const areaId = datos.areaCurricularId ?? null;

    if (!Number.isInteger(datos.horasSemanas) || datos.horasSemanas < 1) {
      throw new BadRequestException(
        'Las horas semanales son obligatorias y deben ser un número entero mayor a 0',
      );
    }

    if (areaId) {
      await this.ensureAreaExists(areaId);
    }
    let creado: { id: string };
    try {
      creado = await this.prisma.componente_curricular.create({
        data: {
          area_curricular_id: areaId,
          nombre: datos.nombre.trim(),
          codigo,
          horas_semanas: datos.horasSemanas,
          descripcion: datos.descripcion ?? null,
        },
        select: { id: true },
      });
    } catch (error) {
      this.lanzarSiCodigoDuplicado(error, codigo);
    }

    return this.findOne(creado.id);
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

    if (filtro?.gradoId) {
      where.componente_grado = { some: { grado_id: filtro.gradoId } };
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
      include: INCLUDE_COMPONENTE,
      orderBy: [{ nombre: 'asc' }, { codigo: 'asc' }],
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
      include: INCLUDE_COMPONENTE,
    });

    if (!record) {
      throw new NotFoundException(
        `Componente curricular con id '${id}' no encontrado`,
      );
    }

    return ComponenteCurricularEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de un componente curricular; si `areaCurricularId` llega en nulo, se quita el área.
   */
  async update(
    id: string,
    datos: DatosActualizacionComponenteCurricular,
  ): Promise<ComponenteCurricularEntity> {
    const existing = await this.prisma.componente_curricular.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(
        `Componente curricular con id '${id}' no encontrado`,
      );
    }

    const codigo =
      datos.codigo !== undefined ? this.normalizarCodigo(datos.codigo) : undefined;

    if (datos.areaCurricularId) {
      await this.ensureAreaExists(datos.areaCurricularId);
    }
    const data: Prisma.componente_curricularUncheckedUpdateInput = {};
    if (datos.areaCurricularId !== undefined) {
      data.area_curricular_id = datos.areaCurricularId;
    }
    if (datos.nombre !== undefined) {
      data.nombre = datos.nombre.trim();
    }
    if (codigo !== undefined) {
      data.codigo = codigo;
    }
    if (datos.horasSemanas !== undefined) {
      data.horas_semanas = datos.horasSemanas;
    }
    if (datos.descripcion !== undefined) {
      data.descripcion = datos.descripcion;
    }

    try {
      await this.prisma.componente_curricular.update({ where: { id }, data });
    } catch (error) {
      if (codigo !== undefined) {
        this.lanzarSiCodigoDuplicado(error, codigo);
      }
      throw error;
    }

    return this.findOne(id);
  }

  /**
   * Elimina físicamente un componente curricular; si tiene docentes o asignaciones de curso,
   * no se puede eliminar.
   */
  async remove(id: string): Promise<ComponenteCurricularEntity> {
    const existing = await this.findOne(id);

    const [docentesCount, asignacionesCount] = await Promise.all([
      this.prisma.docente_componente.count({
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
    if (asignacionesCount > 0) {
      throw new ConflictException(
        'No se puede eliminar el componente curricular porque tiene asignaciones de curso asociadas',
      );
    }

    await this.prisma.componente_curricular.delete({ where: { id } });

    return existing;
  }
}
