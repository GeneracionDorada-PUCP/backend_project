import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { LoggerService } from '../../../common/logger/logger.service.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { AsignarTutorDto } from './dto/asignar-tutor.dto.js';
import { CreateSeccionGradoAnioDto } from './dto/create-seccion-grado-anio.dto.js';
import { FilterSeccionGradoAnioDto } from './dto/filter-seccion-grado-anio.dto.js';
import { UpdateSeccionGradoAnioDto } from './dto/update-seccion-grado-anio.dto.js';

export interface SeccionDisponibleTutoriaResponse {
  id: string;
  nombre: string;
  aforo: number;
  anio_escolar_id: string;
  grado_id: string;
  docente_tutor_id: string | null;
  grado: {
    id: string;
    nombre: string;
    nivel: string | null;
  };
  anio_escolar: {
    id: string;
    anio: number;
  };
}

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Servicio para la configuración académica de secciones por grado y año escolar (AC/OP 1.5)
 */
@Injectable()
export class SeccionGradoAnioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Registra una nueva sección para un grado y año escolar específico
   * @param dto Datos de creación de la sección
   * @returns Sección creada con relaciones de grado, año escolar y docente tutor
   * @throws {NotFoundException} Si el grado, año escolar o docente tutor no existen
   * @throws {BadRequestException} Si el grado está inactivo o el docente tutor está inactivo
   * @throws {ConflictException} Si ya existe una sección con el mismo nombre en el grado y año o colisión de tutor
   */
  async create(dto: CreateSeccionGradoAnioDto) {
    this.logger.log(
      `Creando sección '${dto.nombre}' para grado '${dto.gradoId}' y año escolar '${dto.anioEscolarId}'`,
    );

    // 1. Validar existencia y vigencia del grado
    const grado = await this.prisma.grado.findUnique({
      where: { id: dto.gradoId },
    });
    if (!grado) {
      throw new NotFoundException(`Grado con id '${dto.gradoId}' no existe`);
    }
    if (!grado.vigente) {
      throw new BadRequestException('El grado seleccionado no se encuentra vigente');
    }

    // 2. Validar existencia del año escolar
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: dto.anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(
        `Año escolar con id '${dto.anioEscolarId}' no existe`,
      );
    }

    // 3. Validar unicidad del nombre de sección en el grado y año escolar
    const nombreNormalizado = dto.nombre.trim();
    const seccionExistente = await this.prisma.seccion_grado_anio.findFirst({
      where: {
        anio_escolar_id: dto.anioEscolarId,
        grado_id: dto.gradoId,
        nombre: {
          equals: nombreNormalizado,
          mode: 'insensitive',
        },
      },
    });
    if (seccionExistente) {
      throw new ConflictException(
        'Ya existe una sección con ese nombre para el grado y año escolar especificado',
      );
    }

    // 4. Si se asigna tutor, validar existencia, actividad y unicidad por año escolar
    if (dto.docenteTutorId) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: dto.docenteTutorId },
      });
      if (!docente) {
        throw new NotFoundException(
          `Docente tutor con id '${dto.docenteTutorId}' no encontrado`,
        );
      }
      if (!docente.activo) {
        throw new BadRequestException(
          'El docente asignado como tutor está inactivo',
        );
      }

      const tutorOcupado = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: dto.anioEscolarId,
          docente_tutor_id: dto.docenteTutorId,
        },
      });
      if (tutorOcupado) {
        throw new ConflictException(
          'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
        );
      }
    }

    try {
      return await this.prisma.seccion_grado_anio.create({
        data: {
          nombre: nombreNormalizado,
          aforo: dto.aforo,
          grado_id: dto.gradoId,
          anio_escolar_id: dto.anioEscolarId,
          docente_tutor_id: dto.docenteTutorId ?? null,
        },
        include: {
          grado: true,
          anio_escolar: true,
          docente: {
            include: {
              persona: true,
            },
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Violación de restricción única (sección, grado, nombre o tutor por año)',
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de secciones de un año escolar determinado, opcionalmente filtrada por grado
   * @param filtro Criterios obligatorios de año escolar y opcionales de grado
   * @returns Lista de secciones con grado, año escolar y docente tutor
   * @throws {NotFoundException} Si el año escolar o el grado no existen
   */
  async findAll(filtro: FilterSeccionGradoAnioDto) {
    this.logger.log(
      `Listando secciones con filtro: anioEscolarId='${filtro.anioEscolarId}', gradoId='${filtro.gradoId ?? 'todos'}'`,
    );

    // Validar existencia del año escolar
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: filtro.anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(
        `Año escolar con id '${filtro.anioEscolarId}' no encontrado`,
      );
    }

    // Validar grado si se especifica
    if (filtro.gradoId) {
      const grado = await this.prisma.grado.findUnique({
        where: { id: filtro.gradoId },
      });
      if (!grado) {
        throw new NotFoundException(
          `Grado con id '${filtro.gradoId}' no encontrado`,
        );
      }
    }

    return this.prisma.seccion_grado_anio.findMany({
      where: {
        anio_escolar_id: filtro.anioEscolarId,
        ...(filtro.gradoId ? { grado_id: filtro.gradoId } : {}),
      },
      include: {
        grado: true,
        anio_escolar: true,
        docente: {
          include: {
            persona: true,
          },
        },
      },
      orderBy: [
        { grado: { nombre: 'asc' } },
        { nombre: 'asc' },
      ],
    });
  }

  /**
   * Obtiene las secciones de un año escolar que no cuentan con docente tutor asignado
   * @param anioEscolarId Identificador UUID del año escolar
   * @returns Lista de secciones disponibles para asignación de tutor
   * @throws {NotFoundException} Si el año escolar no existe
   */
  async findDisponiblesTutoria(
    anioEscolarId: string,
  ): Promise<SeccionDisponibleTutoriaResponse[]> {
    this.logger.log(
      `Consultando secciones disponibles para tutoría en el año escolar: ${anioEscolarId}`,
    );

    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(
        `Año escolar con id '${anioEscolarId}' no encontrado`,
      );
    }

    const secciones = await this.prisma.seccion_grado_anio.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        docente_tutor_id: null,
      },
      include: {
        grado: true,
        anio_escolar: true,
      },
      orderBy: [
        { grado: { nombre: 'asc' } },
        { nombre: 'asc' },
      ],
    });

    return secciones.map((seccion) => {
      const nombreGrado = seccion.grado.nombre;
      const lower = nombreGrado.toLowerCase();
      const nivel = lower.includes('secundaria')
        ? 'Secundaria'
        : lower.includes('primaria')
          ? 'Primaria'
          : lower.includes('inicial')
            ? 'Inicial'
            : null;

      return {
        id: seccion.id,
        nombre: seccion.nombre,
        aforo: seccion.aforo,
        anio_escolar_id: seccion.anio_escolar_id,
        grado_id: seccion.grado_id,
        docente_tutor_id: seccion.docente_tutor_id,
        grado: {
          id: seccion.grado.id,
          nombre: seccion.grado.nombre,
          nivel,
        },
        anio_escolar: {
          id: seccion.anio_escolar.id,
          anio: seccion.anio_escolar.anio,
        },
      };
    });
  }

  /**
   * Asigna o remueve el docente tutor de una sección
   * @param seccionId Identificador UUID de la sección
   * @param dto DTO con el ID del docente o nulo para desasignar
   * @returns Sección actualizada con sus relaciones
   * @throws {NotFoundException} Si la sección o el docente no existen
   * @throws {BadRequestException} Si el docente se encuentra inactivo
   * @throws {ConflictException} Si la sección ya cuenta con tutor asignado o conflicto de unicidad
   */
  async asignarTutor(seccionId: string, dto: AsignarTutorDto) {
    this.logger.log(
      `Asignando tutor para sección '${seccionId}': ${JSON.stringify(dto)}`,
    );

    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id: seccionId },
    });
    if (!seccion) {
      throw new NotFoundException(
        `Sección grado año con id '${seccionId}' no encontrada`,
      );
    }

    if (dto.docenteId !== undefined && dto.docenteId !== null) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: dto.docenteId },
      });
      if (!docente) {
        throw new NotFoundException(
          `Docente con id '${dto.docenteId}' no encontrado`,
        );
      }

      if (!docente.activo) {
        throw new BadRequestException(
          'El docente seleccionado se encuentra inactivo y no puede ser tutor',
        );
      }

      // Regla de negocio AC/OP 1.4: únicamente deben asignarse secciones sin tutor previo
      if (seccion.docente_tutor_id !== null) {
        throw new ConflictException(
          'La sección ya cuenta con un tutor asignado. Debe desasignarlo primero.',
        );
      }

      try {
        return await this.prisma.seccion_grado_anio.update({
          where: { id: seccionId },
          data: {
            docente_tutor_id: dto.docenteId,
          },
          include: {
            grado: true,
            anio_escolar: true,
            docente: {
              include: {
                persona: true,
              },
            },
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new ConflictException(
            'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
          );
        }
        throw error;
      }
    } else {
      // Desasignar tutor
      return await this.prisma.seccion_grado_anio.update({
        where: { id: seccionId },
        data: {
          docente_tutor_id: null,
        },
        include: {
          grado: true,
          anio_escolar: true,
          docente: {
            include: {
              persona: true,
            },
          },
        },
      });
    }
  }

  /**
   * Busca una sección por su identificador UUID
   * @param id Identificador UUID de la sección
   * @returns Sección encontrada con sus relaciones
   * @throws {NotFoundException} Si la sección no existe
   */
  async findOne(id: string) {
    const record = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
      include: {
        anio_escolar: true,
        grado: true,
        docente: {
          include: {
            persona: true,
          },
        },
      },
    });
    if (!record) {
      throw new NotFoundException(
        `Sección grado año con id '${id}' no encontrada`,
      );
    }
    return record;
  }

  /**
   * Actualiza los datos de una sección existente (nombre, aforo, docenteTutorId)
   * @param id Identificador UUID de la sección
   * @param dto Datos a actualizar
   * @returns Sección actualizada
   * @throws {NotFoundException} Si la sección o el nuevo docente tutor no existen
   * @throws {BadRequestException} Si el docente asignado está inactivo
   * @throws {ConflictException} Si el nombre colisiona o el docente ya tiene tutoría en el año escolar
   */
  async update(id: string, dto: UpdateSeccionGradoAnioDto) {
    this.logger.log(
      `Actualizando sección '${id}': ${JSON.stringify(dto)}`,
    );

    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
    });
    if (!existingSeccion(seccion)) {
      throw new NotFoundException(
        `Sección grado año con id '${id}' no encontrada`,
      );
    }

    // 1. Validar colisión de nombre si se modifica
    if (
      dto.nombre &&
      dto.nombre.trim().toLowerCase() !== seccion.nombre.toLowerCase()
    ) {
      const nombreTrimmed = dto.nombre.trim();
      const colision = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: seccion.anio_escolar_id,
          grado_id: seccion.grado_id,
          nombre: {
            equals: nombreTrimmed,
            mode: 'insensitive',
          },
          NOT: { id },
        },
      });
      if (colision) {
        throw new ConflictException(
          'Ya existe una sección con ese nombre para el grado y año escolar especificado',
        );
      }
    }

    // 2. Validar nuevo docente tutor si se proporciona
    if (dto.docenteTutorId !== undefined && dto.docenteTutorId !== null) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: dto.docenteTutorId },
      });
      if (!docente) {
        throw new NotFoundException(
          `Docente tutor con id '${dto.docenteTutorId}' no encontrado`,
        );
      }
      if (!docente.activo) {
        throw new BadRequestException(
          'El docente asignado como tutor está inactivo',
        );
      }

      const tutorOcupado = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: seccion.anio_escolar_id,
          docente_tutor_id: dto.docenteTutorId,
          NOT: { id },
        },
      });
      if (tutorOcupado) {
        throw new ConflictException(
          'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
        );
      }
    }

    const data: Prisma.seccion_grado_anioUpdateInput = {};
    if (dto.nombre !== undefined) {
      data.nombre = dto.nombre.trim();
    }
    if (dto.aforo !== undefined) {
      data.aforo = dto.aforo;
    }
    if (dto.docenteTutorId !== undefined) {
      if (dto.docenteTutorId === null) {
        data.docente = { disconnect: true };
      } else {
        data.docente = { connect: { id: dto.docenteTutorId } };
      }
    }

    try {
      return await this.prisma.seccion_grado_anio.update({
        where: { id },
        data,
        include: {
          grado: true,
          anio_escolar: true,
          docente: {
            include: {
              persona: true,
            },
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Violación de restricción única (sección, grado, nombre o tutor por año)',
        );
      }
      throw error;
    }
  }
}

/**
 * Función auxiliar para verificar la existencia del registro en TypeScript
 */
function existingSeccion(record: unknown): record is { id: string; nombre: string; anio_escolar_id: string; grado_id: string; docente_tutor_id: string | null } {
  return record !== null && record !== undefined;
}
