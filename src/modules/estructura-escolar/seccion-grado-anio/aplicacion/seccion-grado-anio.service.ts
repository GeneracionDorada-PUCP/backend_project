import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { LoggerService } from '../../../../common/logger/logger.service.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import {
  SeccionGradoAnioEntity,
  SeccionDisponibleEntity,
} from '../dominio/seccion-grado-anio.entity.js';
import {
  DatosRegistroSeccionGradoAnio,
  DatosActualizacionSeccionGradoAnio,
  DatosAsignarTutor,
  FiltroSeccionGradoAnio,
  SeccionDisponibleTutoriaResponse,
} from '../dominio/seccion-grado-anio.types.js';

/**
 * @description Servicio para la configuración académica de secciones por grado y año escolar
 */
@Injectable()
export class SeccionGradoAnioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Registra una nueva sección para un grado y año escolar específico
   */
  async create(datos: DatosRegistroSeccionGradoAnio): Promise<SeccionGradoAnioEntity> {
    this.logger.log(
      `Creando sección '${datos.nombre}' para grado '${datos.gradoId}' y año escolar '${datos.anioEscolarId}'`,
    );

    // 1. Validar CHECK aforo > 0
    if (datos.aforo <= 0) {
      throw new BadRequestException('El aforo debe ser estrictamente mayor a 0');
    }

    // 2. Validar existencia y vigencia del grado
    const grado = await this.prisma.grado.findFirst({
      where: {
        id: datos.gradoId,
        fecha_eliminacion: null,
      },
    });
    if (!grado) {
      throw new NotFoundException(`Grado con id '${datos.gradoId}' no existe`);
    }
    if (!grado.vigente) {
      throw new BadRequestException('El grado seleccionado no se encuentra vigente');
    }

    // 3. Validar existencia del año escolar
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: datos.anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(
        `Año escolar con id '${datos.anioEscolarId}' no existe`,
      );
    }

    // 4. Validar UNIQUE (anio_escolar_id, grado_id, nombre)
    const nombreNormalizado = datos.nombre.trim();
    const seccionExistente = await this.prisma.seccion_grado_anio.findFirst({
      where: {
        anio_escolar_id: datos.anioEscolarId,
        grado_id: datos.gradoId,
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

    // 5. Si se asigna tutor, validar existencia, actividad y UNIQUE (anio_escolar_id, tutor_docente_id)
    const tutorId = datos.tutorDocenteId ?? (datos as any).docenteTutorId;
    if (tutorId) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: tutorId },
      });
      if (!docente) {
        throw new NotFoundException(
          `Docente tutor con id '${tutorId}' no encontrado`,
        );
      }
      if (!docente.activo) {
        throw new BadRequestException(
          'El docente asignado como tutor está inactivo',
        );
      }

      const tutorOcupado = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: datos.anioEscolarId,
          tutor_docente_id: tutorId,
        },
      });
      if (tutorOcupado) {
        throw new ConflictException(
          'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
        );
      }
    }

    try {
      const record = await this.prisma.seccion_grado_anio.create({
        data: {
          nombre: nombreNormalizado,
          aforo: datos.aforo,
          grado_id: datos.gradoId,
          anio_escolar_id: datos.anioEscolarId,
          tutor_docente_id: tutorId ?? null,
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
      return SeccionGradoAnioEntity.fromPrisma(record);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Violación de restricción única: combinación de año-grado-nombre o tutor duplicado',
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de secciones de un año escolar determinado, opcionalmente filtrada por grado
   */
  async findAll(filtro: FiltroSeccionGradoAnio): Promise<SeccionGradoAnioEntity[]> {
    this.logger.log(
      `Listando secciones con filtro: anioEscolarId='${filtro.anioEscolarId}', gradoId='${filtro.gradoId ?? 'todos'}'`,
    );

    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: filtro.anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(
        `Año escolar con id '${filtro.anioEscolarId}' no encontrado`,
      );
    }

    if (filtro.gradoId) {
      const grado = await this.prisma.grado.findFirst({
        where: {
          id: filtro.gradoId,
          fecha_eliminacion: null,
        },
      });
      if (!grado) {
        throw new NotFoundException(
          `Grado con id '${filtro.gradoId}' no encontrado`,
        );
      }
    }

    const records = await this.prisma.seccion_grado_anio.findMany({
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

    return records.map((r) => SeccionGradoAnioEntity.fromPrisma(r));
  }

  /**
   * Obtiene las secciones de un año escolar que no cuentan con docente tutor asignado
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
        tutor_docente_id: null,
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
        anioEscolarId: seccion.anio_escolar_id,
        gradoId: seccion.grado_id,
        tutorDocenteId: seccion.tutor_docente_id,
        grado: {
          id: seccion.grado.id,
          nombre: seccion.grado.nombre,
          nivel,
        },
        anioEscolar: {
          id: seccion.anio_escolar.id,
          anio: seccion.anio_escolar.anio,
        },
      };
    });
  }

  /**
   * Asigna o remueve el docente tutor de una sección
   */
  async asignarTutor(
    seccionId: string,
    datos: DatosAsignarTutor,
  ): Promise<SeccionGradoAnioEntity> {
    this.logger.log(
      `Asignando tutor para sección '${seccionId}': ${JSON.stringify(datos)}`,
    );

    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id: seccionId },
    });
    if (!seccion) {
      throw new NotFoundException(
        `Sección grado año con id '${seccionId}' no encontrada`,
      );
    }

    if (datos.docenteId !== undefined && datos.docenteId !== null) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: datos.docenteId },
      });
      if (!docente) {
        throw new NotFoundException(
          `Docente con id '${datos.docenteId}' no encontrado`,
        );
      }

      if (!docente.activo) {
        throw new BadRequestException(
          'El docente seleccionado se encuentra inactivo y no puede ser tutor',
        );
      }

      if (seccion.tutor_docente_id !== null) {
        throw new ConflictException(
          'La sección ya cuenta con un tutor asignado. Debe desasignarlo primero.',
        );
      }

      const tutorOcupado = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: seccion.anio_escolar_id,
          tutor_docente_id: datos.docenteId,
        },
      });
      if (tutorOcupado) {
        throw new ConflictException(
          'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
        );
      }

      try {
        const record = await this.prisma.seccion_grado_anio.update({
          where: { id: seccionId },
          data: {
            tutor_docente_id: datos.docenteId,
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
        return SeccionGradoAnioEntity.fromPrisma(record);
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
      const record = await this.prisma.seccion_grado_anio.update({
        where: { id: seccionId },
        data: {
          tutor_docente_id: null,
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
      return SeccionGradoAnioEntity.fromPrisma(record);
    }
  }

  /**
   * Busca una sección por su identificador UUID
   */
  async findOne(id: string): Promise<SeccionGradoAnioEntity> {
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
    return SeccionGradoAnioEntity.fromPrisma(record);
  }

  /**
   * Actualiza los datos de una sección existente (nombre, aforo, tutorDocenteId)
   */
  async update(
    id: string,
    datos: DatosActualizacionSeccionGradoAnio,
  ): Promise<SeccionGradoAnioEntity> {
    this.logger.log(
      `Actualizando sección '${id}': ${JSON.stringify(datos)}`,
    );

    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
    });
    if (!seccion) {
      throw new NotFoundException(
        `Sección grado año con id '${id}' no encontrada`,
      );
    }

    if (datos.aforo !== undefined && datos.aforo <= 0) {
      throw new BadRequestException('El aforo debe ser estrictamente mayor a 0');
    }

    // 1. Validar colisión de nombre si se modifica
    if (
      datos.nombre &&
      datos.nombre.trim().toLowerCase() !== seccion.nombre.toLowerCase()
    ) {
      const nombreTrimmed = datos.nombre.trim();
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
    const nuevoTutorId = datos.tutorDocenteId !== undefined
      ? datos.tutorDocenteId
      : (datos as any).docenteTutorId;

    if (nuevoTutorId !== undefined && nuevoTutorId !== null) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: nuevoTutorId },
      });
      if (!docente) {
        throw new NotFoundException(
          `Docente tutor con id '${nuevoTutorId}' no encontrado`,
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
          tutor_docente_id: nuevoTutorId,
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
    if (datos.nombre !== undefined) {
      data.nombre = datos.nombre.trim();
    }
    if (datos.aforo !== undefined) {
      data.aforo = datos.aforo;
    }
    if (nuevoTutorId !== undefined) {
      if (nuevoTutorId === null) {
        data.docente = { disconnect: true };
      } else {
        data.docente = { connect: { id: nuevoTutorId } };
      }
    }

    try {
      const record = await this.prisma.seccion_grado_anio.update({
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
      return SeccionGradoAnioEntity.fromPrisma(record);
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
