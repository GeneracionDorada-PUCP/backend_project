import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { CambiosPersona } from '../../personas/dominio/reglas/cambios-persona.js';
import { escribirDatosDePersona } from '../../personas/infraestructura/datos-persona.prisma.js';
import { EstudianteEntity } from '../dominio/estudiante.entity.js';
import type { FiltroEstudiante } from '../dominio/estudiante.types.js';
import {
  RepositorioEstudiantes,
  type VinculoConApoderadoAEscribir,
} from '../dominio/puertos/repositorio-estudiantes.js';

/**
 * Inclusión estándar para consultas de estudiante con persona y apoderados.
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

@Injectable()
export class RepositorioEstudiantesPrisma extends RepositorioEstudiantes {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listar(filtro?: FiltroEstudiante): Promise<EstudianteEntity[]> {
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

    return estudiantes.map((estudiante) => EstudianteEntity.fromPrisma(estudiante));
  }

  async obtener(id: string): Promise<EstudianteEntity | null> {
    const estudiante = await this.prisma.estudiante.findUnique({
      where: { id },
      include: ESTUDIANTE_INCLUDE_RELACIONES,
    });
    if (!estudiante || estudiante.fecha_eliminacion !== null) {
      return null;
    }
    return EstudianteEntity.fromPrisma(estudiante);
  }

  async dniEnUso(dni: string): Promise<boolean> {
    const persona = await this.prisma.persona.findFirst({ where: { dni } });
    return persona !== null;
  }

  async codigoEnUso(codigo: string): Promise<boolean> {
    const estudiante = await this.prisma.estudiante.findFirst({
      where: { codigo_estudiante: codigo },
    });
    return estudiante !== null;
  }

  async apoderadoExiste(apoderadoId: string): Promise<boolean> {
    const apoderado = await this.prisma.apoderado.findUnique({ where: { id: apoderadoId } });
    return apoderado !== null;
  }

  async guardarCambios(
    estudianteId: string,
    personaId: string,
    cambios: CambiosPersona,
    codigoEstudiante?: string,
    vinculo?: VinculoConApoderadoAEscribir,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await escribirDatosDePersona(tx, personaId, cambios);

      if (codigoEstudiante !== undefined) {
        await tx.estudiante.update({
          where: { id: estudianteId },
          data: { codigo_estudiante: codigoEstudiante },
        });
      }

      if (vinculo !== undefined) {
        await tx.estudiante_apoderado.upsert({
          where: {
            estudiante_id_apoderado_id: {
              estudiante_id: estudianteId,
              apoderado_id: vinculo.apoderadoId,
            },
          },
          create: {
            estudiante_id: estudianteId,
            apoderado_id: vinculo.apoderadoId,
            parentesco: vinculo.parentesco ?? 'TUTOR_LEGAL',
            es_principal: vinculo.esPrincipal ?? true,
          },
          update: {
            parentesco: vinculo.parentesco,
            es_principal: vinculo.esPrincipal,
          },
        });
      }
    });
  }
}
