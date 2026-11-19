import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { CambiosPersona } from '../../personas/dominio/reglas/cambios-persona.js';
import { escribirDatosDePersona } from '../../personas/infraestructura/datos-persona.prisma.js';
import { ApoderadoEntity } from '../dominio/apoderado.entity.js';
import type { FiltroApoderado } from '../dominio/apoderado.types.js';
import {
  RepositorioApoderados,
  type VinculoAEscribir,
} from '../dominio/puertos/repositorio-apoderados.js';

/**
 * Inclusión estándar para consultas de apoderado con persona y estudiantes vinculados.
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

@Injectable()
export class RepositorioApoderadosPrisma extends RepositorioApoderados {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listar(filtro?: FiltroApoderado): Promise<ApoderadoEntity[]> {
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

  async obtener(id: string): Promise<ApoderadoEntity | null> {
    const apoderado = await this.prisma.apoderado.findUnique({
      where: { id },
      include: APODERADO_INCLUDE_RELACIONES,
    });
    if (!apoderado || apoderado.fecha_eliminacion !== null) {
      return null;
    }
    return ApoderadoEntity.fromPrisma(apoderado);
  }

  async dniEnUso(dni: string): Promise<boolean> {
    const persona = await this.prisma.persona.findFirst({ where: { dni } });
    return persona !== null;
  }

  async estudianteVigenteExiste(estudianteId: string): Promise<boolean> {
    const estudiante = await this.prisma.estudiante.findUnique({ where: { id: estudianteId } });
    return estudiante !== null && estudiante.fecha_eliminacion === null;
  }

  async guardarCambios(
    apoderadoId: string,
    personaId: string,
    cambios: CambiosPersona,
    vinculo?: VinculoAEscribir,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await escribirDatosDePersona(tx, personaId, cambios);

      if (vinculo !== undefined) {
        await tx.estudiante_apoderado.upsert({
          where: {
            estudiante_id_apoderado_id: {
              estudiante_id: vinculo.estudianteId,
              apoderado_id: apoderadoId,
            },
          },
          create: {
            estudiante_id: vinculo.estudianteId,
            apoderado_id: apoderadoId,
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
