import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, estado_asignacion_periodo_enum, estado_periodo } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import {
  evaluarCierreGeneral,
  type ConfiguracionCurricularCierre,
  type EvaluacionCierreGeneral,
} from '../dominio/evaluar-cierre-general.js';

export interface VerificacionCierreGeneral extends EvaluacionCierreGeneral {
  periodoAcademicoId: string;
  anioEscolarId: string;
  anio: number;
  orden: number;
  estado: estado_periodo;
  fechaCierre: Date | null;
}

export const CODIGO_CIERRE_BLOQUEADO = 'CIERRE_GENERAL_BLOQUEADO';

type Cliente = Prisma.TransactionClient | PrismaService;

interface ConfiguracionAsignacion {
  configuracion: ConfiguracionCurricularCierre;
  observaciones: string[];
}

/**
 * Cierre general de un bimestre por el Director (A5). Reutiliza el estado de PV-02 y el de
 * periodo_academico; no calcula notas, no toca otros bimestres y no cierra por fecha.
 *
 * @author Sergio Ingunza (A4/A5)
 * @since 2026-11-03
 */
@Injectable()
export class CierreGeneralService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly competenciasExigibles: CompetenciasExigiblesService,
  ) {}

  /** Vista previa de solo lectura: qué asignaciones impiden cerrar el bimestre. */
  async verificar(periodoAcademicoId: string): Promise<VerificacionCierreGeneral> {
    const configuraciones = await this.configuracionesDe(periodoAcademicoId);
    return this.evaluar(this.prisma, periodoAcademicoId, configuraciones);
  }

  /**
   * Cierra el bimestre si cumple las condiciones. La configuración curricular se consulta antes
   * de la transacción para no retener bloqueos durante muchas consultas; los estados de
   * finalización se vuelven a leer bajo el bloqueo del periodo, el mismo que toman la finalización
   * docente y las escrituras de notas, para que ningún curso cambie entre validar y cerrar.
   *
   * @throws ConflictException con `codigo` CIERRE_GENERAL_BLOQUEADO y `detalle` con los faltantes
   */
  async cerrar(periodoAcademicoId: string): Promise<VerificacionCierreGeneral> {
    const configuraciones = await this.configuracionesDe(periodoAcademicoId);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
          await tx.$executeRaw`SELECT id FROM periodo_academico WHERE id = ${periodoAcademicoId}::uuid FOR UPDATE`;
          const verificacion = await this.evaluar(tx, periodoAcademicoId, configuraciones);
          // Repetir la solicitud no cambia la fecha de cierre original.
          if (verificacion.estado === estado_periodo.CERRADO) {
            return verificacion;
          }
          if (verificacion.estado !== estado_periodo.ABIERTO) {
            throw new ConflictException('Solo se puede cerrar un periodo académico ABIERTO');
          }
          if (!verificacion.puedeCerrar) {
            const pendientes = verificacion.asignaciones.filter((fila) => fila.bloquea).length;
            throw new ConflictException({
              message: verificacion.asignaciones.length
                ? `No se puede cerrar el bimestre: ${pendientes} curso(s) impiden el cierre.`
                : 'No se puede cerrar el bimestre: no tiene cursos asignados.',
              codigo: CODIGO_CIERRE_BLOQUEADO,
              detalle: verificacion,
            });
          }
          const cerrado = await tx.periodo_academico.update({
            where: { id: periodoAcademicoId },
            data: { estado: estado_periodo.CERRADO, fecha_cierre: new Date() },
            select: { estado: true, fecha_cierre: true },
          });
          return { ...verificacion, estado: cerrado.estado, fechaCierre: cerrado.fecha_cierre };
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
        (error.code === 'P2028' ||
          error.code === 'P2034' ||
          (error.code === 'P2010' && ['55P03', '40P01'].includes(String(error.meta?.code))))
      ) {
        throw new ConflictException(
          'Otra operación está modificando este bimestre. Actualiza y vuelve a intentarlo.',
        );
      }
      throw error;
    }
  }

  private async evaluar(
    cliente: Cliente,
    periodoAcademicoId: string,
    configuraciones: Map<string, ConfiguracionAsignacion>,
  ): Promise<VerificacionCierreGeneral> {
    const periodo = await this.periodo(cliente, periodoAcademicoId);
    const asignaciones = await this.asignacionesDe(cliente, periodo.anio_escolar_id);
    const estados = await cliente.estado_asignacion_periodo.findMany({
      where: { periodo_academico_id: periodoAcademicoId },
      select: { asignacion_curso_id: true, estado: true },
    });
    const estadoPorAsignacion = new Map(
      estados.map((fila) => [fila.asignacion_curso_id, fila.estado]),
    );
    const evaluacion = evaluarCierreGeneral(
      asignaciones.map((asignacion) => {
        const seccion = asignacion.horario.seccion_grado_anio;
        const persona = asignacion.docente_componente.docente.persona;
        const configuracion = configuraciones.get(asignacion.id);
        return {
          asignacionCursoId: asignacion.id,
          curso: asignacion.docente_componente.componente_curricular.nombre,
          grado: seccion.grado.nombre,
          seccion: seccion.nombre,
          docente: `${persona.nombres} ${persona.apellido_paterno}`,
          // Una asignación creada después de consultar la configuración no se da por válida.
          configuracion: configuracion?.configuracion ?? 'INCOMPLETA',
          observaciones: configuracion?.observaciones ?? [],
          estadoFinalizacion:
            estadoPorAsignacion.get(asignacion.id) ?? estado_asignacion_periodo_enum.EN_PROCESO,
        };
      }),
    );
    return {
      ...evaluacion,
      periodoAcademicoId,
      anioEscolarId: periodo.anio_escolar_id,
      anio: periodo.anio_escolar.anio,
      orden: periodo.orden,
      estado: periodo.estado,
      fechaCierre: periodo.fecha_cierre,
    };
  }

  private async configuracionesDe(
    periodoAcademicoId: string,
  ): Promise<Map<string, ConfiguracionAsignacion>> {
    const periodo = await this.periodo(this.prisma, periodoAcademicoId);
    const asignaciones = await this.asignacionesDe(this.prisma, periodo.anio_escolar_id);
    const consultas = await Promise.all(
      asignaciones.map(async ({ id }) => {
        const consulta = await this.competenciasExigibles.consultar(id);
        return [
          id,
          {
            configuracion: consulta.estadoConfiguracion,
            observaciones: consulta.observaciones,
          },
        ] as const;
      }),
    );
    return new Map(consultas);
  }

  private async periodo(cliente: Cliente, periodoAcademicoId: string) {
    const periodo = await cliente.periodo_academico.findUnique({
      where: { id: periodoAcademicoId },
      select: {
        anio_escolar_id: true,
        orden: true,
        estado: true,
        fecha_cierre: true,
        anio_escolar: { select: { anio: true } },
      },
    });
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    return periodo;
  }

  private asignacionesDe(cliente: Cliente, anioEscolarId: string) {
    return cliente.asignacion_curso.findMany({
      where: {
        horario: { seccion_grado_anio: { anio_escolar_id: anioEscolarId } },
      },
      select: {
        id: true,
        docente_componente: {
          select: {
            docente: {
              select: { persona: { select: { nombres: true, apellido_paterno: true } } },
            },
            componente_curricular: { select: { nombre: true } },
          },
        },
        horario: {
          select: {
            seccion_grado_anio: {
              select: { nombre: true, grado: { select: { nombre: true } } },
            },
          },
        },
      },
    });
  }
}
