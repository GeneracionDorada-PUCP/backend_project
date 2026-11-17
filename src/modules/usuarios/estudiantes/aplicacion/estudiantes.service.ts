import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  DatosActualizacionEstudiante,
  DatosRegistroEstudiante,
  FiltroEstudiante,
} from '../dominio/estudiante.types.js';
import { EstudianteEntity } from '../dominio/estudiante.entity.js';
import { ConsultaMatriculaVigente } from '../dominio/consulta-matricula-vigente.js';
import { estadoDeEstudiante } from '../../dominio/estado-persona.js';

/**
 * @description Inclusión estándar para consultas de estudiante con persona y apoderados
 */
const ESTUDIANTE_INCLUDE_RELACIONES = {
  persona: true,
  estudiante_apoderado: {
    include: {
      apoderado: {
        include: {
          persona: true,
        },
      },
    },
  },
} as const satisfies Prisma.estudianteInclude;

/**
 * @description Servicio encargado de la gestión integral de estudiantes, persona y apoderados
 */
@Injectable()
export class EstudiantesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matriculasVigentes: ConsultaMatriculaVigente,
  ) {}

  /**
   * Registra un nuevo estudiante junto a sus datos personales y apoderado
   */
  async create(dto: DatosRegistroEstudiante): Promise<EstudianteEntity> {
    // 1. Validar que el DNI no exista en la tabla persona
    const personaExistente = await this.prisma.persona.findFirst({
      where: { dni: dto.dni },
    });
    if (personaExistente) {
      throw new ConflictException(`Ya existe una persona registrada con el DNI '${dto.dni}'`);
    }

    // 2. Validar que el código de estudiante no exista
    const estudianteExistente = await this.prisma.estudiante.findFirst({
      where: { codigo_estudiante: dto.codigoEstudiante },
    });
    if (estudianteExistente) {
      throw new ConflictException(
        `Ya existe un estudiante registrado con el código '${dto.codigoEstudiante}'`,
      );
    }

    // 3. Si se especificó apoderado, validar existencia
    if (dto.apoderadoId) {
      const apoderadoExistente = await this.prisma.apoderado.findUnique({
        where: { id: dto.apoderadoId },
      });
      if (!apoderadoExistente) {
        throw new NotFoundException(`El apoderado con ID '${dto.apoderadoId}' no existe`);
      }
    }

    // 4. Validar que el correo no esté en uso si se especifica
    if (dto.correo) {
      const correoNormalizado = dto.correo.trim().toLowerCase();
      const cuentaConCorreo = await this.prisma.cuenta_usuario.findFirst({
        where: { correo_acceso: correoNormalizado },
      });
      if (cuentaConCorreo) {
        throw new ConflictException(
          `El correo '${correoNormalizado}' ya pertenece a otra cuenta de usuario`,
        );
      }
      const personaConCorreo = await this.prisma.persona.findFirst({
        where: { correo: correoNormalizado },
      });
      if (personaConCorreo) {
        throw new ConflictException(
          `El correo '${correoNormalizado}' ya se encuentra registrado para otra persona`,
        );
      }
    }

    // 5. Ejecutar creación atómica en transacción
    const estudianteCreado = await this.prisma.$transaction(async (tx) => {
      const persona = await tx.persona.create({
        data: {
          nombres: dto.nombres.trim(),
          apellido_paterno: dto.apellidoPaterno.trim(),
          apellido_materno: dto.apellidoMaterno?.trim() ?? null,
          dni: dto.dni.trim(),
          fecha_nacimiento: dto.fechaNacimiento ?? new Date(),
          genero: dto.genero?.trim() ?? null,
          direccion: dto.direccion?.trim() ?? null,
          telefono: dto.telefono?.trim() ?? null,
          correo: dto.correo?.trim().toLowerCase() ?? null,
        },
      });

      const nuevoEstudiante = await tx.estudiante.create({
        data: {
          persona_id: persona.id,
          codigo_estudiante: dto.codigoEstudiante.trim(),
        },
      });

      if (dto.apoderadoId) {
        await tx.estudiante_apoderado.create({
          data: {
            estudiante_id: nuevoEstudiante.id,
            apoderado_id: dto.apoderadoId,
            parentesco: dto.parentesco ?? 'TUTOR_LEGAL',
            es_principal: dto.esPrincipal ?? true,
          },
        });
      }

      return nuevoEstudiante;
    });

    return this.leerUno(estudianteCreado.id);
  }

  /**
   * Obtiene la lista de estudiantes registrados (excluyendo eliminados lógicamente)
   */
  async findAll(filtro?: FiltroEstudiante): Promise<EstudianteEntity[]> {
    const where: Prisma.estudianteWhereInput = {
      fecha_eliminacion:
        filtro?.activo !== undefined ? (filtro.activo ? null : { not: null }) : null,
    };

    if (filtro?.buscar && filtro.buscar.trim().length > 0) {
      const texto = filtro.buscar.trim();
      where.OR = [
        { codigo_estudiante: { contains: texto, mode: 'insensitive' } },
        { persona: { nombres: { contains: texto, mode: 'insensitive' } } },
        { persona: { apellido_paterno: { contains: texto, mode: 'insensitive' } } },
        { persona: { apellido_materno: { contains: texto, mode: 'insensitive' } } },
        { persona: { dni: { contains: texto, mode: 'insensitive' } } },
      ];
    }

    const estudiantes = await this.prisma.estudiante.findMany({
      where,
      include: ESTUDIANTE_INCLUDE_RELACIONES,
      orderBy: [
        { persona: { apellido_paterno: 'asc' } },
        { persona: { apellido_materno: 'asc' } },
        { persona: { nombres: 'asc' } },
      ],
    });

    const { hayAnioActivo, vigentes } = await this.matriculasVigentes.deEstudiantes(
      estudiantes.map((estudiante) => estudiante.id),
    );
    return estudiantes.map((estudiante) =>
      this.conEstado(EstudianteEntity.fromPrisma(estudiante), hayAnioActivo, vigentes),
    );
  }

  /**
   * Busca un estudiante por su ID, con el estado que se muestra
   */
  async findOne(id: string): Promise<EstudianteEntity> {
    const estudiante = await this.leerUno(id);
    const { hayAnioActivo, vigentes } = await this.matriculasVigentes.deEstudiantes([
      estudiante.id,
    ]);
    return this.conEstado(estudiante, hayAnioActivo, vigentes);
  }

  /** Estado que se muestra: activo si tiene matrícula vigente en el año activo; sin año activo, ninguno. */
  private conEstado(
    estudiante: EstudianteEntity,
    hayAnioActivo: boolean,
    vigentes: ReadonlySet<string>,
  ): EstudianteEntity {
    estudiante.estado = estadoDeEstudiante(hayAnioActivo ? vigentes.has(estudiante.id) : null);
    return estudiante;
  }

  /** Lee un estudiante no eliminado; las operaciones internas la usan para no calcular el estado. */
  private async leerUno(id: string): Promise<EstudianteEntity> {
    const estudiante = await this.prisma.estudiante.findUnique({
      where: { id },
      include: ESTUDIANTE_INCLUDE_RELACIONES,
    });

    if (!estudiante || estudiante.fecha_eliminacion !== null) {
      throw new NotFoundException(`Estudiante con ID '${id}' no encontrado`);
    }

    return EstudianteEntity.fromPrisma(estudiante);
  }

  /**
   * Actualiza los datos de un estudiante
   */
  async update(id: string, dto: DatosActualizacionEstudiante): Promise<EstudianteEntity> {
    const estudianteActual = await this.leerUno(id);

    // Validar código si cambia
    if (dto.codigoEstudiante && dto.codigoEstudiante !== estudianteActual.codigoEstudiante) {
      const codigoDuplicado = await this.prisma.estudiante.findFirst({
        where: { codigo_estudiante: dto.codigoEstudiante },
      });
      if (codigoDuplicado) {
        throw new ConflictException(
          `Ya existe un estudiante registrado con el código '${dto.codigoEstudiante}'`,
        );
      }
    }

    // Validar DNI si cambia
    if (dto.dni && dto.dni !== estudianteActual.persona.dni) {
      const personaDuplicada = await this.prisma.persona.findFirst({
        where: { dni: dto.dni },
      });
      if (personaDuplicada) {
        throw new ConflictException(`Ya existe una persona registrada con el DNI '${dto.dni}'`);
      }
    }

    // Validar apoderado si se provee
    if (dto.apoderadoId) {
      const apoderadoExistente = await this.prisma.apoderado.findUnique({
        where: { id: dto.apoderadoId },
      });
      if (!apoderadoExistente) {
        throw new NotFoundException(`El apoderado con ID '${dto.apoderadoId}' no existe`);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const personaUpdateData: Prisma.personaUpdateInput = {};
      if (dto.nombres !== undefined) {
        personaUpdateData.nombres = dto.nombres.trim();
      }
      if (dto.apellidoPaterno !== undefined) {
        personaUpdateData.apellido_paterno = dto.apellidoPaterno.trim();
      }
      if (dto.apellidoMaterno !== undefined) {
        personaUpdateData.apellido_materno = dto.apellidoMaterno?.trim() ?? null;
      }
      if (dto.dni !== undefined) {
        personaUpdateData.dni = dto.dni.trim();
      }
      if (dto.fechaNacimiento !== undefined) {
        personaUpdateData.fecha_nacimiento = dto.fechaNacimiento;
      }
      if (dto.genero !== undefined) {
        personaUpdateData.genero = dto.genero.trim();
      }
      if (dto.direccion !== undefined) {
        personaUpdateData.direccion = dto.direccion?.trim() ?? null;
      }
      if (dto.telefono !== undefined) {
        personaUpdateData.telefono = dto.telefono?.trim() ?? null;
      }
      if (dto.correo !== undefined) {
        const correoNormalizado = dto.correo?.trim().toLowerCase() ?? null;
        personaUpdateData.correo = correoNormalizado;

        if (correoNormalizado) {
          const personaConCorreo = await tx.persona.findFirst({
            where: {
              correo: correoNormalizado,
              id: { not: estudianteActual.persona.id },
            },
          });
          if (personaConCorreo) {
            throw new ConflictException(
              `El correo '${correoNormalizado}' ya se encuentra registrado para otra persona`,
            );
          }

          const cuentaConCorreo = await tx.cuenta_usuario.findFirst({
            where: {
              correo_acceso: correoNormalizado,
              persona_id: { not: estudianteActual.persona.id },
            },
          });
          if (cuentaConCorreo) {
            throw new ConflictException(
              `El correo '${correoNormalizado}' ya pertenece a otra cuenta de usuario`,
            );
          }
        }
      }

      if (Object.keys(personaUpdateData).length > 0) {
        await tx.persona.update({
          where: { id: estudianteActual.persona.id },
          data: personaUpdateData,
        });
      }

      const estudianteUpdateData: Prisma.estudianteUpdateInput = {};
      if (dto.codigoEstudiante !== undefined) {
        estudianteUpdateData.codigo_estudiante = dto.codigoEstudiante.trim();
      }

      if (Object.keys(estudianteUpdateData).length > 0) {
        await tx.estudiante.update({
          where: { id },
          data: estudianteUpdateData,
        });
      }

      if (dto.apoderadoId !== undefined) {
        await tx.estudiante_apoderado.upsert({
          where: {
            estudiante_id_apoderado_id: {
              estudiante_id: id,
              apoderado_id: dto.apoderadoId,
            },
          },
          create: {
            estudiante_id: id,
            apoderado_id: dto.apoderadoId,
            parentesco: dto.parentesco ?? 'TUTOR_LEGAL',
            es_principal: dto.esPrincipal ?? true,
          },
          update: {
            parentesco: dto.parentesco,
            es_principal: dto.esPrincipal,
          },
        });
      }
    });

    return this.leerUno(id);
  }

  /**
   * Desactiva lógicamente un estudiante
   */
  async remove(id: string): Promise<{ message: string }> {
    await this.leerUno(id);

    await this.prisma.estudiante.update({
      where: { id },
      data: { fecha_eliminacion: new Date() },
    });

    return {
      message: 'Estudiante eliminado correctamente',
    };
  }
}
