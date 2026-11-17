import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { DatosActualizacionEstudiante, FiltroEstudiante } from '../dominio/estudiante.types.js';
import { EstudianteEntity } from '../dominio/estudiante.entity.js';
import { ConsultaMatriculaVigente } from '../dominio/consulta-matricula-vigente.js';
import { estadoDeEstudiante } from '../../dominio/estado-persona.js';
import { cambiosDePersona } from '../../personas/dominio/reglas/cambios-persona.js';
import {
  escribirDatosDePersona,
  validarDniLibre,
} from '../../personas/infraestructura/datos-persona.prisma.js';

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
      await validarDniLibre(this.prisma, dto.dni);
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
      await escribirDatosDePersona(tx, estudianteActual.persona.id, cambiosDePersona(dto));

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
}
