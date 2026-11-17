import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { DatosActualizacionApoderado, FiltroApoderado } from '../dominio/apoderado.types.js';
import { ApoderadoEntity } from '../dominio/apoderado.entity.js';
import { cambiosDePersona } from '../../personas/dominio/reglas/cambios-persona.js';
import {
  escribirDatosDePersona,
  validarDniLibre,
} from '../../personas/infraestructura/datos-persona.prisma.js';

/**
 * @description Inclusión estándar para consultas de apoderado con persona y estudiantes vinculados
 */
const APODERADO_INCLUDE_RELACIONES = {
  // De la cuenta solo el estado: la fila completa trae datos sensibles como el hash de la contraseña
  persona: { include: { cuenta_usuario: { select: { estado: true } } } },
  estudiante_apoderado: {
    include: {
      estudiante: {
        include: {
          persona: true,
        },
      },
    },
  },
} as const satisfies Prisma.apoderadoInclude;

/**
 * @description Servicio encargado de la gestión integral de apoderados, persona y vinculación con estudiantes
 */
@Injectable()
export class ApoderadosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Obtiene la lista de apoderados registrados (excluyendo eliminados lógicamente)
   */
  async findAll(filtro?: FiltroApoderado): Promise<ApoderadoEntity[]> {
    const where: Prisma.apoderadoWhereInput = {
      fecha_eliminacion:
        filtro?.activo !== undefined ? (filtro.activo ? null : { not: null }) : null,
    };

    if (filtro?.buscar && filtro.buscar.trim().length > 0) {
      const texto = filtro.buscar.trim();
      where.persona = {
        OR: [
          { nombres: { contains: texto, mode: 'insensitive' } },
          { apellido_paterno: { contains: texto, mode: 'insensitive' } },
          { apellido_materno: { contains: texto, mode: 'insensitive' } },
          { dni: { contains: texto, mode: 'insensitive' } },
        ],
      };
    }

    const apoderados = await this.prisma.apoderado.findMany({
      where,
      include: APODERADO_INCLUDE_RELACIONES,
      orderBy: [
        { persona: { apellido_paterno: 'asc' } },
        { persona: { apellido_materno: 'asc' } },
        { persona: { nombres: 'asc' } },
      ],
    });

    return apoderados.map((apoderado) => ApoderadoEntity.fromPrisma(apoderado));
  }

  /**
   * Busca un apoderado por su ID
   */
  async findOne(id: string): Promise<ApoderadoEntity> {
    const apoderado = await this.prisma.apoderado.findUnique({
      where: { id },
      include: APODERADO_INCLUDE_RELACIONES,
    });

    if (!apoderado || apoderado.fecha_eliminacion !== null) {
      throw new NotFoundException(`Apoderado con ID '${id}' no encontrado`);
    }

    return ApoderadoEntity.fromPrisma(apoderado);
  }

  /**
   * Actualiza los datos personales o vinculaciones de un apoderado
   */
  async update(id: string, dto: DatosActualizacionApoderado): Promise<ApoderadoEntity> {
    const apoderadoActual = await this.findOne(id);

    // Validar DNI si cambia
    if (dto.dni && dto.dni !== apoderadoActual.persona.dni) {
      await validarDniLibre(this.prisma, dto.dni);
    }

    // Validar estudiante si se provee
    if (dto.estudianteId) {
      const estudianteExistente = await this.prisma.estudiante.findUnique({
        where: { id: dto.estudianteId },
      });
      if (!estudianteExistente || estudianteExistente.fecha_eliminacion !== null) {
        throw new NotFoundException(`El estudiante con ID '${dto.estudianteId}' no existe`);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await escribirDatosDePersona(tx, apoderadoActual.persona.id, cambiosDePersona(dto));

      if (dto.estudianteId !== undefined) {
        await tx.estudiante_apoderado.upsert({
          where: {
            estudiante_id_apoderado_id: {
              estudiante_id: dto.estudianteId,
              apoderado_id: id,
            },
          },
          create: {
            estudiante_id: dto.estudianteId,
            apoderado_id: id,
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

    return this.findOne(id);
  }
}
