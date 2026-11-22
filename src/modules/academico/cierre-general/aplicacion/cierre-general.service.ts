import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  estado_asignacion_periodo_enum,
  estado_periodo,
  estado_resultado_competencia,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import { ConsolidacionNotasService } from '../../consolidacion-notas/aplicacion/consolidacion-notas.service.js';
import { CoberturaEntregablesService } from '../../entregables/aplicacion/cobertura-entregables.service.js';
import {
  ConsolidacionAnualService,
  type BloqueoConsolidacionAnual,
} from '../../consolidacion-anual/aplicacion/consolidacion-anual.service.js';
import {
  evaluarCierreGeneral,
  type ConfiguracionCurricularCierre,
  type EvaluacionCierreGeneral,
} from '../dominio/evaluar-cierre-general.js';

export interface VerificacionCierreGeneral extends Omit<EvaluacionCierreGeneral, 'asignaciones'> {
  asignaciones: FilaCierreGeneralDetallada[];
  periodoAcademicoId: string;
  anioEscolarId: string;
  anio: number;
  orden: number;
  estado: estado_periodo;
  fechaCierre: Date | null;
  bloqueosAnuales: BloqueoConsolidacionAnual[];
}
interface VerificacionCierreInterna extends VerificacionCierreGeneral {
  periodosAnio: Array<{ id: string; orden: number; estado: estado_periodo }>;
}

export interface DetalleBloqueoCierre {
  matriculaId: string;
  estudiante: string;
  competenciaId: string;
  competencia: string;
  estado: string;
  entregables: Array<{ id: string; titulo: string }>;
}

export type FilaCierreGeneralDetallada = EvaluacionCierreGeneral['asignaciones'][number] & {
  detalleBloqueos: DetalleBloqueoCierre[];
};

export const CODIGO_CIERRE_BLOQUEADO = 'CIERRE_GENERAL_BLOQUEADO';

type Cliente = Prisma.TransactionClient | PrismaService;

interface ConfiguracionAsignacion {
  configuracion: ConfiguracionCurricularCierre;
  observaciones: string[];
  seccionGradoAnioId: string;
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
    private readonly consolidacionNotas: ConsolidacionNotasService,
    private readonly coberturaEntregables: CoberturaEntregablesService,
    private readonly consolidacionAnual: ConsolidacionAnualService,
  ) {}

  async abrir(periodoAcademicoId: string, usuarioId: string) {
    const periodo = await this.periodo(this.prisma, periodoAcademicoId);
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      await tx.$executeRaw`SELECT id FROM anio_escolar WHERE id = ${periodo.anio_escolar_id}::uuid FOR UPDATE`;
      const anio = await tx.anio_escolar.findUnique({ where: { id: periodo.anio_escolar_id } });
      if (anio?.activo !== 'ACTIVO') {
        throw new ConflictException('El año escolar debe estar activo');
      }
      const periodos = await tx.periodo_academico.findMany({
        where: { anio_escolar_id: periodo.anio_escolar_id }, orderBy: { orden: 'asc' },
      });
      const actual = periodos.find(p => p.id === periodoAcademicoId);
      if (!actual || actual.estado !== estado_periodo.POR_ABRIR) {
        throw new ConflictException('Solo se puede abrir un periodo POR_ABRIR');
      }
      if (periodos.some(p => p.estado === estado_periodo.ABIERTO) ||
          periodos.some(p => p.orden < actual.orden && p.estado !== estado_periodo.CERRADO)) {
        throw new ConflictException('Cierra los periodos anteriores antes de abrir el siguiente');
      }
      const abierto = await tx.periodo_academico.update({
        where: { id: actual.id }, data: { estado: estado_periodo.ABIERTO, fecha_cierre: null },
      });
      await tx.log_auditoria.create({ data: {
        cuenta_usuario_id: usuarioId, accion: 'ABRIR_PERIODO_ACADEMICO',
        entidad_afectada: 'periodo_academico', entidad_id: actual.id,
        datos_antes: { estado: actual.estado }, datos_despues: { estado: abierto.estado }, resultado: 'EXITO',
      } });
      return abierto;
    });
  }

  /** Vista previa de solo lectura: qué asignaciones impiden cerrar el bimestre. */
  async verificar(
    periodoAcademicoId: string,
    seccionGradoAnioId?: string,
  ): Promise<VerificacionCierreGeneral> {
    const periodo = await this.periodo(this.prisma, periodoAcademicoId);
    const asignaciones = await this.asignacionesDe(this.prisma, periodo.anio_escolar_id);
    const configuraciones = await this.configuracionesDe(periodoAcademicoId, asignaciones);
    const { periodosAnio: _periodosAnio, ...respuesta } = await this.evaluar(
      this.prisma,
      periodoAcademicoId,
      configuraciones,
      asignaciones,
      seccionGradoAnioId,
    );
    return respuesta;
  }

  /**
   * Cierra el bimestre si cumple las condiciones. La configuración curricular se consulta antes
   * de la transacción para no retener bloqueos durante muchas consultas; los estados de
   * finalización se vuelven a leer bajo el bloqueo del periodo, el mismo que toman la finalización
   * docente y las escrituras de notas, para que ningún curso cambie entre validar y cerrar.
   *
   * @throws ConflictException con `codigo` CIERRE_GENERAL_BLOQUEADO y `detalle` con los faltantes
   */
  async cerrar(periodoAcademicoId: string, usuarioId: string): Promise<VerificacionCierreGeneral> {
    const configuraciones = await this.configuracionesDe(periodoAcademicoId);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
          await tx.$executeRaw`SELECT id FROM periodo_academico WHERE id = ${periodoAcademicoId}::uuid FOR UPDATE`;
          const verificacion = await this.evaluar(tx, periodoAcademicoId, configuraciones);
          // Repetir la solicitud no cambia la fecha de cierre original.
          if (verificacion.estado === estado_periodo.CERRADO) {
            const { periodosAnio: _periodosAnio, ...respuesta } = verificacion;
            return respuesta;
          }
          if (verificacion.estado !== estado_periodo.ABIERTO) {
            throw new ConflictException('Solo se puede cerrar un periodo académico ABIERTO');
          }
          if (!verificacion.puedeCerrar) {
            const pendientes = verificacion.asignaciones.filter((fila) => fila.bloquea).length;
            throw new ConflictException({
              message: verificacion.bloqueosAnuales.length
                ? `No se puede cerrar el último periodo: ${verificacion.bloqueosAnuales.length} validación(es) anuales impiden la consolidación.`
                : verificacion.asignaciones.length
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
          const periodos = verificacion.periodosAnio;
          const ultimoPeriodo = periodos.at(-1);
          if (ultimoPeriodo?.id === periodoAcademicoId) {
            await this.consolidacionAnual.consolidarAutomaticamente(
              tx,
              verificacion.anioEscolarId,
              usuarioId,
            );
          }
          const { periodosAnio: _periodosAnio, ...respuesta } = verificacion;
          return { ...respuesta, estado: cerrado.estado, fechaCierre: cerrado.fecha_cierre };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5000,
          timeout: 120000,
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
    asignacionesPrecargadas?: Awaited<ReturnType<CierreGeneralService['asignacionesDe']>>,
    seccionGradoAnioId?: string,
  ): Promise<VerificacionCierreInterna> {
    const periodo = await this.periodo(cliente, periodoAcademicoId);
    const periodosConfigurados = periodo.anio_escolar.periodo_academico ?? [];
    const periodosAnio = periodosConfigurados.length
      ? periodosConfigurados
      : [{ id: periodoAcademicoId, orden: periodo.orden, estado: periodo.estado }];
    const asignaciones =
      asignacionesPrecargadas ?? (await this.asignacionesDe(cliente, periodo.anio_escolar_id));
    const estados = await cliente.estado_asignacion_periodo.findMany({
      where: { periodo_academico_id: periodoAcademicoId },
      select: { asignacion_curso_id: true, estado: true },
    });
    const estadoPorAsignacion = new Map(
      estados.map((fila) => [fila.asignacion_curso_id, fila.estado]),
    );
    const evaluacionGlobal = evaluarCierreGeneral(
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
    const asignacionesVisibles = seccionGradoAnioId
      ? evaluacionGlobal.asignaciones.filter(
          (fila) => configuraciones.get(fila.asignacionCursoId)?.seccionGradoAnioId === seccionGradoAnioId,
        )
      : evaluacionGlobal.asignaciones;
    const evaluacion = seccionGradoAnioId
      ? evaluarCierreGeneral(asignacionesVisibles)
      : evaluacionGlobal;
    const asignacionesDetalladas = await Promise.all(
      evaluacionGlobal.asignaciones.map(async (fila): Promise<FilaCierreGeneralDetallada> => {
        if (!fila.bloquea && fila.configuracion === 'CONFIGURADA') {
          const oficiales = await this.consolidacionNotas.consultarPersistidos(
            cliente, fila.asignacionCursoId, periodoAcademicoId,
          );
          const pendientes = oficiales.resultados.filter((item) => !item.completo);
          const sinConsolidacionRequerida = oficiales.sinCompetenciasEvaluables === true;
          return {
            ...fila,
            bloquea: !sinConsolidacionRequerida && !oficiales.completo,
            motivo:
              sinConsolidacionRequerida || oficiales.completo
                ? null
                : 'Falta guardar la consolidación oficial por competencias',
            detalleBloqueos: sinConsolidacionRequerida
              ? []
              : pendientes.map((item) => ({
              matriculaId: item.matriculaId, estudiante: item.estudiante,
              competenciaId: item.competenciaId, competencia: item.competencia,
              estado: item.estado, entregables: [],
              })),
          };
        }
        if (!fila.bloquea || fila.configuracion !== 'CONFIGURADA') {
          return { ...fila, detalleBloqueos: [] };
        }
        const [cobertura, oficiales] = await Promise.all([
          this.coberturaEntregables.consultarCobertura(
            { asignacionCursoId: fila.asignacionCursoId, periodoAcademicoId },
            cliente,
          ),
          this.consolidacionNotas.consultarResultadosOficiales(
            cliente,
            fila.asignacionCursoId,
            periodoAcademicoId,
          ),
        ]);
        const seccionId = configuraciones.get(fila.asignacionCursoId)?.seccionGradoAnioId;
        const matriculas = seccionId
          ? await cliente.matricula.findMany({
              where: { seccion_grado_anio_id: seccionId, estado: 'CONFIRMADA' },
              select: { id: true },
            })
          : [];
        const noTrabajadas = matriculas.length
          ? await cliente.nota_competencia_periodo.findMany({
              where: {
                matricula_id: { in: matriculas.map((matricula) => matricula.id) },
                periodo_academico_id: periodoAcademicoId,
                estado: estado_resultado_competencia.NO_TRABAJADA,
              },
              select: { competencia_id: true },
            })
          : [];
        const noTrabajadaIds = new Set(noTrabajadas.map((registro) => registro.competencia_id));
        const detalles: DetalleBloqueoCierre[] = oficiales.resultados
          .filter(
            (resultado) =>
              !noTrabajadaIds.has(resultado.competenciaId) &&
              (resultado.estado === 'PENDIENTE' || resultado.estado === 'NO_VERIFICABLE'),
          )
          .map((resultado) => ({
            matriculaId: resultado.matriculaId,
            estudiante: resultado.estudiante,
            competenciaId: resultado.competenciaId,
            competencia: resultado.competencia,
            estado: resultado.estado,
            entregables: [
              ...resultado.hojasPendientes.map(({ id, titulo }) => ({ id, titulo })),
              ...resultado.hojasNoVerificables.map(({ id, titulo }) => ({ id, titulo })),
            ],
          }));
        for (const competencia of cobertura.competenciasFaltantes.filter(
          (item) => !noTrabajadaIds.has(item.id),
        )) {
          detalles.push({
            matriculaId: '',
            estudiante: '',
            competenciaId: competencia.id,
            competencia: competencia.nombre,
            estado: 'SIN_ENTREGABLE_EVALUABLE',
            entregables: [],
          });
        }
        return { ...fila, detalleBloqueos: detalles };
      }),
    );
    const bloqueosAnuales =
      periodosAnio.at(-1)?.id === periodoAcademicoId
        ? await this.consolidacionAnual.validarParaCierre(periodo.anio_escolar_id, cliente)
        : [];
    return {
      ...evaluacion,
      // El filtro solo limita la información mostrada; el permiso de cierre siempre se evalúa
      // contra todos los cursos del bimestre.
      puedeCerrar: evaluacionGlobal.puedeCerrar &&
        asignacionesDetalladas.every((fila) => !fila.bloquea) && bloqueosAnuales.length === 0,
      asignaciones: seccionGradoAnioId
        ? asignacionesDetalladas.filter((fila) =>
            configuraciones.get(fila.asignacionCursoId)?.seccionGradoAnioId === seccionGradoAnioId)
        : asignacionesDetalladas,
      bloqueosAnuales,
      periodosAnio,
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
    asignacionesPrecargadas?: Awaited<ReturnType<CierreGeneralService['asignacionesDe']>>,
  ): Promise<Map<string, ConfiguracionAsignacion>> {
    const asignaciones =
      asignacionesPrecargadas ??
      (await this.asignacionesDe(
        this.prisma,
        (await this.periodo(this.prisma, periodoAcademicoId)).anio_escolar_id,
      ));
    const consultas = await Promise.all(
      asignaciones.map(async ({ id, horario }) => {
        const consulta = await this.competenciasExigibles.consultar(id);
        return [
          id,
          {
            configuracion: consulta.estadoConfiguracion,
            observaciones: consulta.observaciones,
            seccionGradoAnioId: horario.seccion_grado_anio.id,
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
        anio_escolar: {
          select: {
            anio: true,
            periodo_academico: {
              orderBy: { orden: 'asc' },
              select: { id: true, orden: true, estado: true },
            },
          },
        },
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
              select: { id: true, nombre: true, grado: { select: { nombre: true } } },
            },
          },
        },
      },
    });
  }
}
