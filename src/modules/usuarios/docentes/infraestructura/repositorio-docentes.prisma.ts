import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { escribirDatosDePersona } from '../../personas/infraestructura/datos-persona.prisma.js';
import { DocenteEntity } from '../dominio/docente.entity.js';
import {
  RepositorioDocentes,
  type CambiosDocente,
  type ComponenteParaValidar,
  type DocenteLeido,
} from '../dominio/puertos/repositorio-docentes.js';

/**
 * Inclusión estándar para consultas de docente con persona y especialidades curriculares.
 */
const DOCENTE_INCLUDE_RELACIONES = {
  // De la cuenta solo el estado y los nombres de rol: la fila completa trae datos sensibles como el hash de la contraseña
  persona: {
    include: {
      cuenta_usuario: {
        select: { estado: true, cuenta_rol: { select: { rol: { select: { nombre: true } } } } },
      },
    },
  },
  docente_componente: {
    include: {
      componente_curricular: true,
    },
  },
} as const satisfies Prisma.docenteInclude;

@Injectable()
export class RepositorioDocentesPrisma extends RepositorioDocentes {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listar(activo?: boolean): Promise<DocenteEntity[]> {
    const where: Prisma.docenteWhereInput = { fecha_eliminacion: null };
    if (activo !== undefined) {
      where.activo = activo;
    }

    const docentes = await this.prisma.docente.findMany({
      where,
      include: DOCENTE_INCLUDE_RELACIONES,
      orderBy: [
        { persona: { apellido_paterno: 'asc' } },
        { persona: { apellido_materno: 'asc' } },
        { persona: { nombres: 'asc' } },
      ],
    });

    return docentes.map((docente) => DocenteEntity.fromPrisma(docente));
  }

  async obtener(id: string): Promise<DocenteLeido | null> {
    const registro = await this.prisma.docente.findUnique({
      where: { id },
      include: DOCENTE_INCLUDE_RELACIONES,
    });
    if (!registro) {
      return null;
    }
    return {
      docente: DocenteEntity.fromPrisma(registro),
      dadoDeBaja: Boolean(registro.fecha_eliminacion),
    };
  }

  async codigoEnUso(codigo: string): Promise<boolean> {
    const docente = await this.prisma.docente.findUnique({ where: { codigo_docente: codigo } });
    return docente !== null;
  }

  async dniEnUso(dni: string): Promise<boolean> {
    const persona = await this.prisma.persona.findFirst({ where: { dni } });
    return persona !== null;
  }

  async componentesPorIds(ids: string[]): Promise<ComponenteParaValidar[]> {
    const componentes = await this.prisma.componente_curricular.findMany({
      where: { id: { in: ids } },
      include: { area_curricular: true },
    });
    return componentes.map((componente) => ({
      id: componente.id,
      areaNoVigente: componente.area_curricular?.vigencia === false,
    }));
  }

  async guardarCambios(
    docenteId: string,
    personaId: string,
    cambios: CambiosDocente,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await escribirDatosDePersona(tx, personaId, cambios.persona);

      const datosDocente: Prisma.docenteUpdateInput = {};
      if (cambios.codigoDocente !== undefined) {
        datosDocente.codigo_docente = cambios.codigoDocente;
      }
      if (cambios.fechaIngreso !== undefined) {
        datosDocente.fecha_ingreso = cambios.fechaIngreso;
      }
      if (cambios.activo !== undefined) {
        datosDocente.activo = cambios.activo;
      }
      if (Object.keys(datosDocente).length > 0) {
        await tx.docente.update({ where: { id: docenteId }, data: datosDocente });
      }

      if (cambios.componentesCurricularesIds !== undefined) {
        await this.reemplazarEspecialidades(tx, docenteId, cambios.componentesCurricularesIds);
      }
    });
  }

  /** Deja al docente con las especialidades indicadas; no se quita una que tenga asignaciones de horario. */
  private async reemplazarEspecialidades(
    tx: Prisma.TransactionClient,
    docenteId: string,
    componentesIds: string[],
  ): Promise<void> {
    const actuales = await tx.docente_componente.findMany({
      where: { docente_id: docenteId },
      select: { componente_curricular_id: true },
    });
    const actualesIds = new Set(actuales.map((a) => a.componente_curricular_id));
    const nuevosIds = new Set(componentesIds);

    const aEliminar = [...actualesIds].filter((compId) => !nuevosIds.has(compId));
    const aAgregar = [...nuevosIds].filter((compId) => !actualesIds.has(compId));

    if (aEliminar.length > 0) {
      const asignaciones = await tx.asignacion_curso.findMany({
        where: {
          docente_id: docenteId,
          componente_curricular_id: { in: aEliminar },
        },
        include: {
          docente_componente: {
            include: {
              componente_curricular: true,
            },
          },
        },
      });

      if (asignaciones.length > 0) {
        const nombresCursos = [
          ...new Set(asignaciones.map((a) => a.docente_componente.componente_curricular.nombre)),
        ].join(', ');
        throw new ConflictException(
          `No se puede desasociar el curso '${nombresCursos}' porque el docente tiene asignaciones de horarios activas asociadas.`,
        );
      }

      await tx.docente_componente.deleteMany({
        where: {
          docente_id: docenteId,
          componente_curricular_id: { in: aEliminar },
        },
      });
    }

    if (aAgregar.length > 0) {
      await tx.docente_componente.createMany({
        data: aAgregar.map((componenteId: string) => ({
          docente_id: docenteId,
          componente_curricular_id: componenteId,
        })),
      });
    }
  }
}
