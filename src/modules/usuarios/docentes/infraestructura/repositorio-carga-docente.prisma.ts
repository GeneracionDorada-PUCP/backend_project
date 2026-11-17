import { Injectable } from '@nestjs/common';
import { estado_matricula, type Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { DocenteAsignacionEntity } from '../dominio/docente-asignacion.entity.js';
import { DocenteTutoriaEntity } from '../dominio/docente-tutoria.entity.js';
import type { FiltroAsignacionesDocente } from '../dominio/docente.types.js';
import { RepositorioCargaDocente } from '../dominio/puertos/repositorio-carga-docente.js';

/**
 * Relaciones que consume la aplicación de una asignación: el curso, su sección y los matriculados confirmados;
 * se omiten los bloques horarios y las franjas, que no se usan.
 */
const INCLUIR_ASIGNACION = {
  docente_componente: {
    include: {
      componente_curricular: {
        include: {
          area_curricular: true,
        },
      },
    },
  },
  horario: {
    include: {
      seccion_grado_anio: {
        include: {
          grado: true,
          anio_escolar: true,
          // Solo las matrículas confirmadas cuentan como estudiantes del curso, igual que en
          // el registro de notas
          matricula: {
            where: { estado: estado_matricula.CONFIRMADA },
            select: { id: true },
          },
        },
      },
    },
  },
} as const satisfies Prisma.asignacion_cursoInclude;

@Injectable()
export class RepositorioCargaDocentePrisma extends RepositorioCargaDocente {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async docenteDeLaCuenta(cuentaId: string): Promise<{ id: string } | null> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaId },
      include: {
        persona: {
          include: {
            docente: true,
          },
        },
      },
    });
    return cuenta?.persona?.docente ?? null;
  }

  async asignaciones(
    docenteId: string,
    filtro: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]> {
    const whereClause: Prisma.asignacion_cursoWhereInput = {
      docente_id: docenteId,
    };

    if (filtro.anioEscolarId || filtro.periodoAcademicoId) {
      whereClause.horario = {
        seccion_grado_anio: {
          ...(filtro.anioEscolarId ? { anio_escolar_id: filtro.anioEscolarId } : {}),
          ...(filtro.periodoAcademicoId
            ? {
                anio_escolar: {
                  periodo_academico: {
                    some: {
                      id: filtro.periodoAcademicoId,
                    },
                  },
                },
              }
            : {}),
        },
      };
    }

    const asignaciones = await this.prisma.asignacion_curso.findMany({
      where: whereClause,
      include: INCLUIR_ASIGNACION,
      orderBy: [
        {
          horario: {
            seccion_grado_anio: {
              nombre: 'asc',
            },
          },
        },
      ],
    });

    return asignaciones.map((asignacion) => DocenteAsignacionEntity.fromPrisma(asignacion));
  }

  async asignacion(
    docenteId: string,
    asignacionId: string,
  ): Promise<DocenteAsignacionEntity | null> {
    const registro = await this.prisma.asignacion_curso.findFirst({
      where: {
        id: asignacionId,
        docente_componente: {
          docente_id: docenteId,
        },
      },
      include: INCLUIR_ASIGNACION,
    });
    return registro ? DocenteAsignacionEntity.fromPrisma(registro) : null;
  }

  async tutorias(docenteId: string, anioEscolarId?: string): Promise<DocenteTutoriaEntity[]> {
    const tutorias = await this.prisma.seccion_grado_anio.findMany({
      where: {
        tutor_docente_id: docenteId,
        ...(anioEscolarId ? { anio_escolar_id: anioEscolarId } : {}),
      },
      include: {
        grado: true,
        anio_escolar: true,
      },
      orderBy: [{ anio_escolar: { anio: 'desc' } }, { nombre: 'asc' }],
    });

    return tutorias.map((tutoria) => DocenteTutoriaEntity.fromPrisma(tutoria));
  }
}
