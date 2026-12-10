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
import { competenciaAplicaAGrado } from '../../competencias-exigibles/dominio/correspondencia-grado-ciclo.js';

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
      throw new BadRequestException(`El área curricular '${id}' no existe o ha sido eliminada`);
    }
  }

  /** Verifica que todos los grados seleccionados existan y estén vigentes. */
  private async ensureGradosExisten(gradoIds: string[]): Promise<void> {
    if (gradoIds.length === 0) {
      throw new BadRequestException('Debe seleccionar al menos un grado');
    }
    const idsUnicos = [...new Set(gradoIds)];
    const grados = await this.prisma.grado.findMany({
      where: { id: { in: idsUnicos }, fecha_eliminacion: null, vigente: true },
      select: { id: true, area_curricular_id: true },
    });
    if (grados.length !== idsUnicos.length) {
      const encontrados = new Set(grados.map((grado) => grado.id));
      const faltantes = idsUnicos.filter((id) => !encontrados.has(id));
      throw new BadRequestException(`Grados inexistentes o no vigentes: ${faltantes.join(', ')}`);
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
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException(
        `El código interno '${codigo}' ya está registrado en otro componente curricular`,
      );
    }
    throw error;
  }

  /** Sincroniza las competencias exigibles del área que aplican a los grados del componente. */
  private async sincronizarCompetenciasExigibles(
    tx: Prisma.TransactionClient,
    componenteId: string,
    areaId: string | null,
    gradoIds: string[],
    limpiarPrevias: boolean,
  ): Promise<void> {
    if (limpiarPrevias) {
      await tx.componente_grado_competencia.deleteMany({
        where: { componente_curricular_id: componenteId },
      });
    }
    if (!areaId || gradoIds.length === 0) {
      return;
    }
    const [grados, competencias] = await Promise.all([
      tx.grado.findMany({
        where: { id: { in: gradoIds } },
        select: { id: true, nombre: true, edad_inferior: true },
      }),
      tx.competencia.findMany({
        where: { area_curricular_id: areaId, fecha_eliminacion: null },
        select: { id: true, ciclo: true },
      }),
    ]);
    const asociaciones = grados.flatMap((grado) =>
      competencias
        .filter((comp) => competenciaAplicaAGrado(comp.ciclo, grado))
        .map((comp) => ({
          componente_curricular_id: componenteId,
          grado_id: grado.id,
          competencia_id: comp.id,
          ciclo_aplicable: comp.ciclo,
        })),
    );
    if (asociaciones.length > 0) {
      await tx.componente_grado_competencia.createMany({
        data: asociaciones,
        skipDuplicates: true,
      });
    }
  }

  /**
   * Registra un nuevo componente curricular con sus horas pedagógicas semanales
   */
  async create(datos: DatosRegistroComponenteCurricular): Promise<ComponenteCurricularEntity> {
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
    await this.ensureGradosExisten(datos.gradoIds);
    const anioEscolar = await this.obtenerAnioEditable(datos.anioEscolarId);
    await this.ensureCodigoDisponible(codigo);
    let creado: { id: string };
    try {
      creado = await this.prisma.$transaction(async (tx) => {
        const componente = await tx.componente_curricular.create({
          data: {
            area_curricular_id: areaId,
            nombre: datos.nombre.trim(),
            codigo,
            horas_semanas: datos.horasSemanas,
            descripcion: datos.descripcion ?? null,
            anio_inicio: anioEscolar.anio,
            anio_fin: null,
            fecha_eliminacion: null,
          },
          select: { id: true, area_curricular_id: true },
        });
        await tx.componente_grado.createMany({
          data: datos.gradoIds.map((gradoId) => ({
            componente_curricular_id: componente.id,
            grado_id: gradoId,
          })),
        });
        if (areaId) {
          await this.sincronizarCompetenciasExigibles(tx, componente.id, areaId, datos.gradoIds, false);
        }
        return componente;
      });
    } catch (error) {
      this.lanzarSiCodigoDuplicado(error, codigo);
    }

    return this.findOne(creado.id);
  }

  /**
   * Obtiene la lista de componentes curriculares según filtros opcionales
   */
  async findAll(filtro?: FiltroComponenteCurricular): Promise<ComponenteCurricularEntity[]> {
    const where: Prisma.componente_curricularWhereInput = { fecha_eliminacion: null };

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

    return records.map((record) => ComponenteCurricularEntity.fromPrisma(record));
  }

  /** Catálogo por año y códigos reservados (incluye lógicamente eliminados). */
  async catalogo(anioEscolarId: string) {
    const anioEscolar = await this.obtenerAnio(anioEscolarId);
    const historico = anioEscolar.activo === 'CERRADO';
    const [records, codigos] = await Promise.all([
      this.prisma.componente_curricular.findMany({
        where: {
          anio_inicio: { lte: anioEscolar.anio },
          ...(historico
            ? { OR: [{ anio_fin: null }, { anio_fin: { gte: anioEscolar.anio } }] }
            : { anio_fin: null, fecha_eliminacion: null }),
        },
        include: INCLUDE_COMPONENTE,
        orderBy: [{ nombre: 'asc' }, { codigo: 'asc' }],
      }),
      this.prisma.componente_curricular.findMany({ select: { codigo: true } }),
    ]);
    return {
      componentes: records.map((record) => ComponenteCurricularEntity.fromPrisma(record)),
      codigosReservados: codigos.map(({ codigo }) => codigo),
    };
  }

  private async obtenerAnio(anioEscolarId: string) {
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: anioEscolarId },
      select: { id: true, anio: true, activo: true },
    });
    if (!anio) {
      throw new NotFoundException(`Año escolar '${anioEscolarId}' no encontrado`);
    }
    return anio;
  }

  private async obtenerAnioEditable(anioEscolarId: string) {
    const anio = await this.obtenerAnio(anioEscolarId);
    if (anio.activo === 'CERRADO') {
      throw new BadRequestException('No se pueden modificar componentes de un año escolar cerrado');
    }
    return anio;
  }

  /** Comprueba todos los códigos, incluso los de componentes eliminados lógicamente. */
  private async ensureCodigoDisponible(codigo: string, excluirId?: string): Promise<void> {
    const existentes = await this.prisma.componente_curricular.findMany({
      where: {
        codigo: { equals: codigo, mode: 'insensitive' },
        ...(excluirId ? { id: { not: excluirId } } : {}),
      },
      select: { id: true, area_curricular_id: true },
      take: 1,
    });
    if (existentes.length) {
      throw new ConflictException(
        `El código interno '${codigo}' ya está registrado en otro componente curricular`,
      );
    }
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
      throw new NotFoundException(`Componente curricular con id '${id}' no encontrado`);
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
    if (!datos.anioEscolarId) {
      throw new BadRequestException('El año escolar es obligatorio');
    }
    const anioEscolar = await this.obtenerAnioEditable(datos.anioEscolarId);
    const existing = await this.prisma.componente_curricular.findFirst({
      where: {
        id,
        fecha_eliminacion: null,
        anio_inicio: { lte: anioEscolar.anio },
        anio_fin: null,
      },
      select: { id: true, area_curricular_id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Componente curricular con id '${id}' no encontrado`);
    }

    const codigo = datos.codigo !== undefined ? this.normalizarCodigo(datos.codigo) : undefined;
    if (codigo !== undefined) {
      await this.ensureCodigoDisponible(codigo, id);
    }

    if (datos.areaCurricularId) {
      await this.ensureAreaExists(datos.areaCurricularId);
    }
    if (datos.gradoIds !== undefined) {
      await this.ensureGradosExisten(datos.gradoIds);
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
      await this.prisma.$transaction(async (tx) => {
        await tx.componente_curricular.update({ where: { id }, data });
        if (datos.gradoIds !== undefined) {
          await tx.componente_grado.deleteMany({
            where: { componente_curricular_id: id, grado_id: { notIn: datos.gradoIds } },
          });
          await tx.componente_grado.createMany({
            data: datos.gradoIds.map((gradoId) => ({
              componente_curricular_id: id,
              grado_id: gradoId,
            })),
            skipDuplicates: true,
          });
        }
        if (datos.areaCurricularId !== undefined || datos.gradoIds !== undefined) {
          const areaEfectiva =
            datos.areaCurricularId !== undefined ? datos.areaCurricularId : existing.area_curricular_id;
          const gradosEfectivos =
            datos.gradoIds ??
            (
              await tx.componente_grado.findMany({
                where: { componente_curricular_id: id },
                select: { grado_id: true },
              })
            ).map((fila) => fila.grado_id);
          await this.sincronizarCompetenciasExigibles(tx, id, areaEfectiva, gradosEfectivos, true);
        }
      });
    } catch (error) {
      if (codigo !== undefined) {
        this.lanzarSiCodigoDuplicado(error, codigo);
      }
      throw error;
    }

    return this.findOne(id);
  }

  /**
   * Registra la baja lógica del componente en el año escolar seleccionado.
   */
  async remove(id: string, anioEscolarId: string): Promise<ComponenteCurricularEntity> {
    const anio = await this.obtenerAnioEditable(anioEscolarId);
    const existing = await this.prisma.componente_curricular.findFirst({
      where: { id, fecha_eliminacion: null, anio_inicio: { lte: anio.anio }, anio_fin: null },
      include: INCLUDE_COMPONENTE,
    });
    if (!existing) {
      throw new NotFoundException(`Componente curricular con id '${id}' no encontrado`);
    }
    await this.prisma.componente_curricular.update({
      where: { id },
      data: { anio_fin: anio.anio, fecha_eliminacion: new Date(), fecha_modificacion: new Date() },
    });
    return ComponenteCurricularEntity.fromPrisma({
      ...existing,
      anio_fin: anio.anio,
      fecha_eliminacion: new Date(),
    });
  }
}
