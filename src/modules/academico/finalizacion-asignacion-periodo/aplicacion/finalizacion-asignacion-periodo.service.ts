import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, estado_asignacion_periodo_enum, estado_periodo } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';

export interface EstadoAsignacionPeriodoRespuesta {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  anioEscolarId: string;
  estado: estado_asignacion_periodo_enum;
  finalizadoPorId: string | null;
  fechaFinalizacion: Date | null;
}

type ClientePrisma = Prisma.TransactionClient;

@Injectable()
export class FinalizacionAsignacionPeriodoService {
  constructor(private readonly prisma: PrismaService) {}

  async consultar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<EstadoAsignacionPeriodoRespuesta> {
    const contexto = await this.validarContexto(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      cuentaUsuarioId,
    );
    const estado = await this.prisma.estado_asignacion_periodo.findUnique({
      where: {
        asignacion_curso_id_periodo_academico_id: {
          asignacion_curso_id: asignacionCursoId,
          periodo_academico_id: periodoAcademicoId,
        },
      },
    });

    return this.respuesta(contexto.anioEscolarId, asignacionCursoId, periodoAcademicoId, estado);
  }

  async finalizar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<EstadoAsignacionPeriodoRespuesta> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Serializa las solicitudes que compiten por la misma asignación y periodo.
          // La clave primaria compuesta protege además la inserción concurrente.
          await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
          await tx.$executeRaw`SELECT id FROM asignacion_curso WHERE id = ${asignacionCursoId}::uuid FOR UPDATE`;
          await tx.$executeRaw`SELECT id FROM periodo_academico WHERE id = ${periodoAcademicoId}::uuid FOR UPDATE`;

          const contexto = await this.validarContexto(
            tx,
            asignacionCursoId,
            periodoAcademicoId,
            cuentaUsuarioId,
          );
          const existente = await tx.estado_asignacion_periodo.findUnique({
            where: {
              asignacion_curso_id_periodo_academico_id: {
                asignacion_curso_id: asignacionCursoId,
                periodo_academico_id: periodoAcademicoId,
              },
            },
          });

          // Una repetición de la misma solicitud no cambia el actor ni la fecha original.
          if (existente?.estado === estado_asignacion_periodo_enum.FINALIZADO) {
            return this.respuesta(
              contexto.anioEscolarId,
              asignacionCursoId,
              periodoAcademicoId,
              existente,
            );
          }
          if (contexto.periodo.estado !== estado_periodo.ABIERTO) {
            throw new ConflictException(
              'Solo se puede finalizar una asignación mientras el periodo académico está ABIERTO',
            );
          }

          const ahora = new Date();
          const registro = existente
            ? await tx.estado_asignacion_periodo.update({
                where: {
                  asignacion_curso_id_periodo_academico_id: {
                    asignacion_curso_id: asignacionCursoId,
                    periodo_academico_id: periodoAcademicoId,
                  },
                },
                data: {
                  estado: estado_asignacion_periodo_enum.FINALIZADO,
                  finalizado_por_id: cuentaUsuarioId,
                  fecha_finalizacion: ahora,
                },
              })
            : await tx.estado_asignacion_periodo.create({
                data: {
                  asignacion_curso_id: asignacionCursoId,
                  periodo_academico_id: periodoAcademicoId,
                  estado: estado_asignacion_periodo_enum.FINALIZADO,
                  finalizado_por_id: cuentaUsuarioId,
                  fecha_finalizacion: ahora,
                },
              });

          return this.respuesta(
            contexto.anioEscolarId,
            asignacionCursoId,
            periodoAcademicoId,
            registro,
          );
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5000,
          timeout: 15000,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2002' ||
          error.code === 'P2028' ||
          error.code === 'P2034' ||
          (error.code === 'P2010' && ['55P03', '40P01'].includes(String(error.meta?.code))))
      ) {
        throw new ConflictException(
          'Otra operación está modificando esta asignación. Actualiza y vuelve a intentarlo.',
        );
      }
      throw error;
    }
  }

  private async validarContexto(
    prisma: ClientePrisma | PrismaService,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ) {
    const cuenta = await prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      select: { persona_id: true },
    });
    if (!cuenta) {
      throw new ForbiddenException('La cuenta no está vinculada a una persona');
    }
    const docente = await prisma.docente.findFirst({
      where: { persona_id: cuenta.persona_id, activo: true },
      select: { id: true },
    });
    if (!docente) {
      throw new ForbiddenException('No existe un perfil docente activo para esta cuenta');
    }

    const asignacion = await prisma.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      select: {
        docente_id: true,
        horario: {
          select: {
            seccion_grado_anio: { select: { anio_escolar_id: true } },
          },
        },
      },
    });
    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }
    if (asignacion.docente_id !== docente.id) {
      throw new ForbiddenException('El docente no es titular de la asignación de curso');
    }

    const periodo = await prisma.periodo_academico.findUnique({
      where: { id: periodoAcademicoId },
      select: { estado: true, anio_escolar_id: true },
    });
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    const anioEscolarId = asignacion.horario.seccion_grado_anio.anio_escolar_id;
    if (anioEscolarId !== periodo.anio_escolar_id) {
      throw new ConflictException(
        'La asignación de curso y el periodo académico pertenecen a años escolares distintos',
      );
    }

    return { anioEscolarId, periodo };
  }

  private respuesta(
    anioEscolarId: string,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    estado: {
      estado: estado_asignacion_periodo_enum;
      finalizado_por_id: string | null;
      fecha_finalizacion: Date | null;
    } | null,
  ): EstadoAsignacionPeriodoRespuesta {
    return {
      asignacionCursoId,
      periodoAcademicoId,
      anioEscolarId,
      estado: estado?.estado ?? estado_asignacion_periodo_enum.EN_PROCESO,
      finalizadoPorId: estado?.finalizado_por_id ?? null,
      fechaFinalizacion: estado?.fecha_finalizacion ?? null,
    };
  }
}
