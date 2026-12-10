import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  Prisma,
  estado_asignacion_periodo_enum,
  estado_entregable,
  estado_evidencia,
  estado_resultado_competencia,
  estado_periodo,
  tipo_registro,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { bloquearAsignacionPeriodo } from '../../finalizacion-asignacion-periodo/aplicacion/bloqueo-asignacion-periodo.js';
import {
  SELECCION_COMPETENCIAS_ADICIONALES,
  competenciasEfectivas,
  type NodoConCompetencias,
} from '../../entregables/dominio/competencias-entregable.js';
import {
  clasificarPromedio,
  consolidarPromedioNumericoPonderado,
  consolidarPromedioCualitativoPonderado,
  evidenciaCalificada,
  formatearNotaCuantitativa,
  redondearNota,
} from '../dominio/consolidacion-notas.js';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import {
  ExoneracionesService,
  claveCobertura,
} from '../../exoneraciones/aplicacion/exoneraciones.service.js';
import { PromocionService } from '../../promocion/aplicacion/promocion.service.js';

type Cliente = PrismaService | Prisma.TransactionClient;

interface EvidenciaCalculable {
  id: string;
  matricula_id: string;
  estado: estado_evidencia;
  nota_original: Prisma.Decimal | null;
  nivel_logro_id: string | null;
  nivel_logro: { nombre: string; valor_ordinal: number } | null;
}

interface NodoEntregable extends NodoConCompetencias {
  id: string;
  titulo: string;
  estado: estado_entregable;
  entregable_padre_id: string | null;
  peso_componente: Prisma.Decimal | number;
  asignacion_curso_id?: string;
  asignacion_curso?: {
    docente_componente?: {
      componente_curricular?: { nombre: string; codigo?: string | null } | null;
    } | null;
  } | null;
  other_entregable: { id: string }[];
  evidencia: EvidenciaCalculable[];
}

export type EstadoConsolidacion =
  'CALIFICADO' | 'PENDIENTE' | 'EXONERADO_SIN_NOTA' | 'NO_VERIFICABLE' | 'NO_TRABAJADA';

export interface AporteEvidenciaConsolidacion {
  cursoId: string;
  cursoNombre: string;
  docenteNombre?: string | null;
  entregableId: string;
  entregableTitulo: string;
  notaNumerica: number | null;
  nivelLogro: string | null;
  peso?: number;
}

/** Hoja exigida sin nota para un estudiante. */
export interface HojaPendienteConsolidacion {
  id: string;
  titulo: string;
  estado: estado_entregable;
}

/** Hoja cuya exoneración no se puede verificar (PV-05); no cuenta como exoneración válida. */
export interface HojaNoVerificableConsolidacion {
  id: string;
  titulo: string;
  motivo: string;
}

export interface ValidacionManualEstudiante {
  matriculaId: string;
  competenciaId: string;
  nivel: string;
  observacion?: string;
}

export interface ResultadoConsolidacion {
  matriculaId: string;
  /** "Apellidos, Nombres" del estudiante. */
  estudiante: string;
  competenciaId: string;
  competencia: string;
  estado: EstadoConsolidacion;
  entregablesAplicables: number;
  evidenciasCalificadas: number;
  evidenciasPendientes: number;
  exoneraciones: number;
  promedioExacto: string | null;
  promedioMostrado: string | null;
  nivelLogro: { id: string; nombre: string; valorOrdinal: number } | null;
  /** Nivel de logro sugerido matemáticamente a partir de las evidencias */
  nivelLogroSugerido?: { id: string; nombre: string; valorOrdinal: number } | null;
  /** Indica si el nivel fue validado/modificado manualmente por el docente */
  esValidacionManual?: boolean;
  /** Observación o justificación docente */
  observacion?: string | null;
  /** Docente o usuario validador */
  docenteValidador?: string | null;
  /** Fecha en la que se registró la validación */
  fechaValidacion?: Date | string | null;
  completo: boolean;
  faltantes: string[];
  /** Detalle de lo que falta; vacío en resultados leídos desde la persistencia oficial. */
  hojasPendientes: HojaPendienteConsolidacion[];
  hojasNoVerificables: HojaNoVerificableConsolidacion[];
  /** Aportes de evidencias de todos los cursos del área que nutren esta competencia */
  aportes?: AporteEvidenciaConsolidacion[];
}

/**
 * CALCULADO: resultado del motor sobre las evidencias actuales (asignación EN_PROCESO).
 * PERSISTIDO: resultado oficial guardado en nota_competencia_periodo (asignación FINALIZADA).
 */
export type OrigenConsolidacion = 'CALCULADO' | 'PERSISTIDO';

export interface ConsolidacionNotasRespuesta {
  consolidacionConfirmada?: boolean;
  asignacionCursoId: string;
  periodoAcademicoId: string;
  anioEscolarId: string;
  anio: number;
  tipoRegistro: tipo_registro;
  periodoEstado: estado_periodo;
  resultados: ResultadoConsolidacion[];
  notasPersistidas: number;
  completo: boolean;
  /** El curso no tiene hojas del periodo asociadas a ninguna competencia. */
  sinCompetenciasEvaluables?: boolean;
  observaciones: string[];
  origen: OrigenConsolidacion;
  cursosArea?: Array<{
    id: string;
    nombre: string;
    codigo?: string;
    docente?: string | null;
    estadoContenido: estado_asignacion_periodo_enum;
  }>;
  contenidoAreaCompleto?: boolean;
}

/** Resultado oficial guardado de una competencia en un periodo. */
export interface ResultadoOficialPeriodo {
  competenciaId: string;
  periodoAcademicoId: string;
  estado: EstadoConsolidacion;
  promedioMostrado: string | null;
  nivelLogro: string | null;
}

interface MatriculaConfirmada {
  id: string;
  estudiante: string;
}

type ContextoConsolidacion = Awaited<ReturnType<ConsolidacionNotasService['construirContexto']>>;

/**
 * Consolidación oficial por matrícula, competencia y periodo (PV-01/PV-06).
 *
 * Es la única fuente de resultados por competencia: el docente la consulta, previsualiza y
 * guarda, y otros módulos la reutilizan con `consultarResultadosOficiales` (A4 para validar la
 * finalización y A5 para leer las notas) sin volver a calcular promedios ni exoneraciones.
 *
 * @author Equipo A3; contrato oficial para A4/A5: Sergio Ingunza (A4)
 * @since 2026-10-29
 */
@Injectable()
export class ConsolidacionNotasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly competenciasExigibles: CompetenciasExigiblesService,
    private readonly exoneraciones: ExoneracionesService,
    @Optional()
    private readonly promocionService?: PromocionService,
  ) {}

  private async tieneConsolidacionConfirmada(
    cliente: Cliente,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<boolean> {
    const confirmacion = await cliente.log_auditoria.findFirst({
      where: {
        accion: 'CONFIRMAR_CONSOLIDACION_CURSO',
        entidad_afectada: 'asignacion_curso',
        entidad_id: asignacionCursoId,
        datos_despues: { path: ['periodoAcademicoId'], equals: periodoAcademicoId },
      },
    });
    return Boolean(confirmacion);
  }

  async consultar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<ConsolidacionNotasRespuesta> {
    const contexto = await this.validarContexto(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      cuentaUsuarioId,
    );
    const respuesta = await this.leerPersistidos(this.prisma, contexto);
    const consolidacionConfirmada = await this.tieneConsolidacionConfirmada(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
    );
    return { ...respuesta, consolidacionConfirmada };
  }

  async previsualizar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<ConsolidacionNotasRespuesta> {
    const contexto = await this.validarContexto(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      cuentaUsuarioId,
    );
    const consolidacionConfirmada = await this.tieneConsolidacionConfirmada(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
    );
    if (contexto.periodoEstado === estado_periodo.CERRADO) {
      const persistida = await this.leerPersistidos(this.prisma, contexto);
      return { ...persistida, consolidacionConfirmada };
    }
    const calculada = await this.calcular(this.prisma, contexto);
    return { ...calculada, consolidacionConfirmada };
  }

  /**
   * Contrato oficial de resultados por asignación y periodo para otros módulos (A4, A5).
   * No valida la cuenta: quien llama ya autorizó la operación. Con la asignación FINALIZADA
   * devuelve lo persistido; si está EN_PROCESO, el cálculo actual del motor. Distingue
   * CALIFICADO, PENDIENTE, EXONERADO_SIN_NOTA, NO_VERIFICABLE y NO_TRABAJADA sin inventar valores.
   *
   * @param cliente cliente Prisma o la transacción de quien llama, para leer bajo sus bloqueos
   */
  async consultarResultadosOficiales(
    cliente: Cliente,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<ConsolidacionNotasRespuesta> {
    const contexto = await this.construirContexto(cliente, asignacionCursoId, periodoAcademicoId);
    if (contexto.periodoEstado === estado_periodo.CERRADO) {
      return this.leerPersistidos(cliente, contexto);
    }
    return this.calcular(cliente, contexto);
  }

  async consultarPersistidos(
    cliente: Cliente,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<ConsolidacionNotasRespuesta> {
    const contexto = await this.construirContexto(cliente, asignacionCursoId, periodoAcademicoId);
    return this.leerPersistidos(cliente, contexto);
  }

  /**
   * Resultados oficiales guardados de una matrícula en varios periodos (lectura para A5). Solo
   * devuelve lo persistido: no calcula ni completa valores que A3 todavía no consolidó.
   */
  async listarOficialesDeMatricula(
    cliente: Cliente,
    matriculaId: string,
    periodoAcademicoIds: string[],
  ): Promise<ResultadoOficialPeriodo[]> {
    const filas = await cliente.nota_competencia_periodo.findMany({
      where: { matricula_id: matriculaId, periodo_academico_id: { in: periodoAcademicoIds } },
      select: {
        competencia_id: true,
        periodo_academico_id: true,
        estado: true,
        valor_numerico: true,
        promedio_ordinal: true,
        nivel_logro: { select: { nombre: true } },
      },
    });
    return filas.map((fila) => ({
      competenciaId: fila.competencia_id,
      periodoAcademicoId: fila.periodo_academico_id,
      estado: this.estadoRespuesta(fila.estado),
      promedioMostrado: fila.valor_numerico
            ? formatearNotaCuantitativa(fila.valor_numerico)
            : null,
      nivelLogro: fila.nivel_logro?.nombre ?? null,
    }));
  }

  /**
   * Persiste como oficiales unos resultados ya calculados, dentro de la transacción de quien
   * llama (que debe tener el bloqueo de la asignación y el periodo). Lo usan `guardar` y la
   * finalización de A4, para que lo persistido sea exactamente lo validado.
   *
   * @returns cantidad de resultados completos (CALIFICADO o EXONERADO_SIN_NOTA)
   */
  async persistirResultadosOficiales(
    tx: Prisma.TransactionClient,
    respuesta: ConsolidacionNotasRespuesta,
  ): Promise<number> {
    if (respuesta.origen !== 'CALCULADO') {
      throw new ConflictException('Solo se pueden persistir resultados recién calculados');
    }
    for (const item of respuesta.resultados) {
      const valores = {
        nivel_logro_id: item.nivelLogro?.id ?? null,
        promedio_ordinal:
          respuesta.tipoRegistro === tipo_registro.CUALITATIVO && item.promedioExacto
            ? new Prisma.Decimal(item.promedioExacto)
            : null,
        valor_numerico:
          respuesta.tipoRegistro === tipo_registro.CUANTITATIVO && item.promedioExacto
            ? new Prisma.Decimal(item.promedioExacto)
            : null,
        // Un CALIFICADO sin nivel no es un resultado oficial válido. Puede aparecer cuando
        // el cálculo queda en empate o no encuentra una equivalencia numérica; debe quedar
        // pendiente para que el docente lo resuelva.
        estado:
          item.estado === 'CALIFICADO' && !item.nivelLogro
            ? estado_resultado_competencia.PENDIENTE
            : this.estadoPersistido(item.estado),
      };
      await tx.nota_competencia_periodo.upsert({
        where: {
          matricula_id_competencia_id_periodo_academico_id: {
            matricula_id: item.matriculaId,
            competencia_id: item.competenciaId,
            periodo_academico_id: respuesta.periodoAcademicoId,
          },
        },
        create: {
          matricula_id: item.matriculaId,
          competencia_id: item.competenciaId,
          periodo_academico_id: respuesta.periodoAcademicoId,
          ...valores,
        },
        update: { ...valores, fecha_modificacion: new Date() },
      });
    }
    return respuesta.resultados.filter(
      (item) => item.estado === 'CALIFICADO' || item.estado === 'EXONERADO_SIN_NOTA',
    ).length;
  }

  async guardar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
    validaciones?: ValidacionManualEstudiante[],
    confirmarCierre = true,
  ): Promise<ConsolidacionNotasRespuesta> {
    const respuestaConsolidacion = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
        await bloquearAsignacionPeriodo(tx, asignacionCursoId, periodoAcademicoId, 'SHARE');
        const contexto = await this.validarContexto(
          tx,
          asignacionCursoId,
          periodoAcademicoId,
          cuentaUsuarioId,
        );
        if (contexto.periodoEstado !== estado_periodo.ABIERTO) {
          throw new ConflictException(
            'Solo se puede guardar la consolidación de un periodo académico ABIERTO',
          );
        }
        const yaConfirmada = await this.tieneConsolidacionConfirmada(
          tx,
          asignacionCursoId,
          periodoAcademicoId,
        );
        if (yaConfirmada) {
          throw new ConflictException(
            'La consolidación de competencias de este curso ya fue guardada y se encuentra en modo solo lectura.',
          );
        }
        const resultado = await this.calcular(tx, contexto);

        if (resultado.cursosArea && resultado.cursosArea.length > 1 && !resultado.contenidoAreaCompleto) {
          throw new ConflictException(
            'La consolidaciÃ³n por competencias se habilita cuando todos los cursos aportantes del Ã¡rea cierran sus contenidos.',
          );
        }

        if (validaciones && validaciones.length > 0) {
          const nivelesLogro = await tx.nivel_logro.findMany();
          const mapaNiveles = new Map(nivelesLogro.map((n) => [n.nombre.toUpperCase(), n]));
          const mapaNivelesId = new Map(nivelesLogro.map((n) => [n.id, n]));

          for (const val of validaciones) {
            const nivelObj =
              mapaNiveles.get(val.nivel.trim().toUpperCase()) ?? mapaNivelesId.get(val.nivel);
            if (!nivelObj) {
              throw new BadRequestException(`El nivel de logro "${val.nivel}" no es válido`);
            }
            const item = resultado.resultados.find(
              (r) => r.matriculaId === val.matriculaId && r.competenciaId === val.competenciaId,
            );

            // El cliente puede reenviar una fila ya validada al guardar o finalizar la matriz.
            // No debe crear una nueva auditoría ni cambiar el docente visible si el nivel y la
            // observación manuales no cambiaron realmente.
            const observacionNueva = val.observacion ?? null;
            const esMismaValidacion =
              Boolean(item?.esValidacionManual) &&
              item?.nivelLogro?.nombre === nivelObj.nombre &&
              (item?.observacion ?? null) === observacionNueva;
            if (esMismaValidacion) {
              continue;
            }

            const valores = {
              nivel_logro_id: nivelObj.id,
              promedio_ordinal:
                contexto.tipoRegistro === tipo_registro.CUALITATIVO && item?.promedioExacto
                  ? new Prisma.Decimal(item.promedioExacto)
                  : null,
              valor_numerico:
                contexto.tipoRegistro === tipo_registro.CUANTITATIVO && item?.promedioExacto
                  ? new Prisma.Decimal(item.promedioExacto)
                  : null,
              estado: estado_resultado_competencia.CALIFICADO,
            };

            const registro = await tx.nota_competencia_periodo.upsert({
              where: {
                matricula_id_competencia_id_periodo_academico_id: {
                  matricula_id: val.matriculaId,
                  competencia_id: val.competenciaId,
                  periodo_academico_id: contexto.periodoAcademicoId,
                },
              },
              create: {
                matricula_id: val.matriculaId,
                competencia_id: val.competenciaId,
                periodo_academico_id: contexto.periodoAcademicoId,
                ...valores,
              },
              update: { ...valores, fecha_modificacion: new Date() },
            });

            await tx.log_auditoria.create({
              data: {
                cuenta_usuario_id: cuentaUsuarioId,
                accion: 'VALIDAR_NOTA_COMPETENCIA',
                entidad_afectada: 'nota_competencia_periodo',
                entidad_id: registro.id,
                datos_antes: {
                  nivelSugerido:
                    item?.nivelLogroSugerido?.nombre ?? item?.nivelLogro?.nombre ?? null,
                },
                datos_despues: {
                  nivelValidado: nivelObj.nombre,
                  observacion: observacionNueva,
                  matriculaId: val.matriculaId,
                  competenciaId: val.competenciaId,
                  periodoAcademicoId: contexto.periodoAcademicoId,
                },
                resultado: 'EXITO',
              },
            });

            if (item) {
              item.nivelLogro = {
                id: nivelObj.id,
                nombre: nivelObj.nombre,
                valorOrdinal: nivelObj.valor_ordinal,
              };
              item.esValidacionManual = true;
              item.observacion = val.observacion ?? null;
              item.estado = 'CALIFICADO';
              item.completo = true;
            }
          }
        }

        const notasPersistidas = await this.persistirResultadosOficiales(tx, resultado);
        const consolidacionConfirmada =
          confirmarCierre && resultado.resultados.every((item) => item.completo);
        if (consolidacionConfirmada) {
          await tx.log_auditoria.create({
            data: {
              cuenta_usuario_id: cuentaUsuarioId,
              accion: 'CONFIRMAR_CONSOLIDACION_CURSO',
              entidad_afectada: 'asignacion_curso',
              entidad_id: asignacionCursoId,
              datos_despues: { periodoAcademicoId },
              resultado: 'EXITO',
            },
          });
        }
        return { ...resultado, notasPersistidas, consolidacionConfirmada };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 15000,
      },
    );

    // Al guardar o actualizar notas oficiales, recalcular la situación de promoción de los estudiantes
    if (this.promocionService) {
      const ids = respuestaConsolidacion.resultados.map((r) => r.matriculaId);
      await this.promocionService.recalcularPorMatriculas(ids);
    }

    return respuestaConsolidacion;
  }

  private async leerPersistidos(
    prisma: Cliente,
    contexto: ContextoConsolidacion,
  ): Promise<ConsolidacionNotasRespuesta> {
    const matriculas = await this.matriculasConfirmadas(prisma, contexto.seccionGradoAnioId);
    const filas = await prisma.nota_competencia_periodo.findMany({
      where: {
        periodo_academico_id: contexto.periodoAcademicoId,
        matricula_id: { in: matriculas.map((matricula) => matricula.id) },
      },
      include: { competencia: true, nivel_logro: true },
    });
    const filaIds = filas.map((f) => f.id).filter(Boolean);
    const auditLogs =
      filaIds.length > 0
        ? await prisma.log_auditoria.findMany({
            where: {
              entidad_id: { in: filaIds },
              accion: 'VALIDAR_NOTA_COMPETENCIA',
            },
            orderBy: { fecha_hora: 'desc' },
            include: {
              cuenta_usuario: {
                select: {
                  persona: {
                    select: { nombres: true, apellido_paterno: true, apellido_materno: true },
                  },
                },
              },
            },
          })
        : [];

    const mapaAudit = new Map<string, (typeof auditLogs)[0]>();
    for (const log of auditLogs) {
      if (log.entidad_id && !mapaAudit.has(log.entidad_id)) {
        mapaAudit.set(log.entidad_id, log);
      }
    }

    const exigibles = await this.competenciasExigibles.consultar(contexto.asignacionCursoId);
    const hojasConCompetencia = await prisma.entregable.count({
      where: {
        asignacion_curso_id: contexto.asignacionCursoId,
        periodo_academico_id: contexto.periodoAcademicoId,
        fecha_eliminacion: null,
        competencia_id: { not: null },
      },
    });
    const sinCompetenciasEvaluables = hojasConCompetencia === 0;
    const porClave = new Map(
      filas.map((fila) => [`${fila.matricula_id}:${fila.competencia_id}`, fila]),
    );
    const resultados: ResultadoConsolidacion[] = [];
    for (const matricula of matriculas) {
      for (const competencia of exigibles.competencias) {
        const fila = porClave.get(`${matricula.id}:${competencia.id}`);
        if (!fila) {
          resultados.push({
            matriculaId: matricula.id,
            estudiante: matricula.estudiante,
            competenciaId: competencia.id,
            competencia: competencia.nombre,
            estado: 'PENDIENTE',
            entregablesAplicables: 0,
            evidenciasCalificadas: 0,
            evidenciasPendientes: 0,
            exoneraciones: 0,
            promedioExacto: null,
            promedioMostrado: null,
            nivelLogro: null,
            nivelLogroSugerido: null,
            esValidacionManual: false,
            observacion: null,
            docenteValidador: null,
            fechaValidacion: null,
            completo: false,
            faltantes: ['SIN_CONSOLIDAR'],
            hojasPendientes: [],
            hojasNoVerificables: [],
          });
          continue;
        }

        const audit = mapaAudit.get(fila.id);
        let observacionPersistida: string | null = null;
        let docenteValidador: string | null = null;
        let fechaValidacion: Date | null = null;

        if (audit?.datos_despues && typeof audit.datos_despues === 'object') {
          const dd = audit.datos_despues as { observacion?: string };
          observacionPersistida = dd.observacion ?? null;
          if (audit.cuenta_usuario?.persona) {
            const p = audit.cuenta_usuario.persona;
            docenteValidador =
              `${p.apellido_paterno} ${p.apellido_materno ?? ''}, ${p.nombres}`.trim();
          }
          fechaValidacion = audit.fecha_hora;
        }

        resultados.push({
          matriculaId: fila.matricula_id,
          estudiante: matricula.estudiante,
          competenciaId: fila.competencia_id,
          competencia: fila.competencia.nombre,
          // PENDIENTE conserva el resultado pendiente de resolver; NO_TRABAJADA
          // solo se asigna mediante la accion explicita de marcar la competencia.
          estado: this.estadoRespuesta(fila.estado),
          entregablesAplicables: 0,
          evidenciasCalificadas: 0,
          evidenciasPendientes: 0,
          exoneraciones: 0,
          promedioExacto:
            fila.valor_numerico?.toString() ?? fila.promedio_ordinal?.toString() ?? null,
          promedioMostrado: fila.valor_numerico
            ? formatearNotaCuantitativa(fila.valor_numerico)
            : null,
          nivelLogro: fila.nivel_logro
            ? {
                id: fila.nivel_logro_id!,
                nombre: fila.nivel_logro.nombre,
                valorOrdinal: fila.nivel_logro.valor_ordinal,
              }
            : null,
          nivelLogroSugerido: fila.promedio_ordinal
            ? {
                id: fila.nivel_logro_id!,
                nombre: fila.nivel_logro?.nombre ?? '',
                valorOrdinal: fila.nivel_logro?.valor_ordinal ?? 0,
              }
            : null,
          esValidacionManual: Boolean(audit),
          observacion: observacionPersistida,
          docenteValidador,
          fechaValidacion,
          completo:
            fila.estado === estado_resultado_competencia.CALIFICADO ||
            fila.estado === estado_resultado_competencia.EXONERADO_SIN_NOTA ||
            fila.estado === estado_resultado_competencia.NO_TRABAJADA,
          faltantes: [],
          hojasPendientes: [],
          hojasNoVerificables: [],
        });
      }
    }
    const asignacionesArea = await prisma.asignacion_curso.findMany({
      where: {
        horario: {
          seccion_grado_anio_id: contexto.seccionGradoAnioId,
        },
        docente_componente: {
          componente_curricular: {
            area_curricular_id: contexto.areaCurricularId,
          },
        },
      },
      select: {
        id: true,
        docente_componente: {
          select: {
            componente_curricular: {
              select: { id: true, nombre: true, codigo: true },
            },
            docente: {
              select: {
                persona: { select: { nombres: true, apellido_paterno: true } },
              },
            },
          },
        },
      },
    });

    const estadosContenido = await prisma.estado_asignacion_periodo.findMany({
      where: {
        asignacion_curso_id: { in: asignacionesArea.map((a) => a.id) },
        periodo_academico_id: contexto.periodoAcademicoId,
      },
      select: { asignacion_curso_id: true, estado: true },
    });
    const mapaEstadosContenido = new Map(
      estadosContenido.map((estado) => [estado.asignacion_curso_id, estado.estado]),
    );
    const cursosArea = asignacionesArea.map((a) => ({
      id: a.id,
      nombre: a.docente_componente?.componente_curricular?.nombre ?? 'Curso',
      codigo: a.docente_componente?.componente_curricular?.codigo ?? '',
      docente: a.docente_componente?.docente?.persona
        ? `${a.docente_componente.docente.persona.nombres} ${a.docente_componente.docente.persona.apellido_paterno}`
        : null,
      estadoContenido:
        mapaEstadosContenido.get(a.id) ?? estado_asignacion_periodo_enum.EN_PROCESO,
    }));

    return {
      asignacionCursoId: contexto.asignacionCursoId,
      periodoAcademicoId: contexto.periodoAcademicoId,
      anioEscolarId: contexto.anioEscolarId,
      anio: contexto.anio,
      tipoRegistro: contexto.tipoRegistro,
      periodoEstado: contexto.periodoEstado,
      resultados,
      notasPersistidas: filas.length,
      // Si el curso no aporta ninguna competencia en este periodo, cerrar contenidos
      // es suficiente: no existe una consolidación colegiada que guardar para esta asignación.
      completo:
        sinCompetenciasEvaluables ||
        (exigibles.estadoConfiguracion !== 'INCOMPLETA' &&
          resultados.every((resultado) => resultado.completo)),
      sinCompetenciasEvaluables,
      observaciones: exigibles.observaciones,
      origen: 'PERSISTIDO',
      cursosArea,
      contenidoAreaCompleto:
        cursosArea.length > 0 &&
        cursosArea.every((curso) => curso.estadoContenido === estado_asignacion_periodo_enum.FINALIZADO),
    };
  }

  /** Contexto del docente titular: valida la cuenta y luego arma el contexto académico. */
  private async validarContexto(
    prisma: Cliente,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<ContextoConsolidacion> {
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
    const contexto = await this.construirContexto(prisma, asignacionCursoId, periodoAcademicoId);
    if (contexto.docenteId !== docente.id) {
      const colegaArea = await prisma.asignacion_curso.findFirst({
        where: {
          docente_id: docente.id,
          horario: {
            seccion_grado_anio_id: contexto.seccionGradoAnioId,
          },
          docente_componente: {
            componente_curricular: {
              area_curricular_id: contexto.areaCurricularId,
            },
          },
        },
        select: { id: true },
      });
      if (!colegaArea) {
        throw new ForbiddenException(
          'El docente no es titular ni docente colegiado del área en esta sección',
        );
      }
    }
    return contexto;
  }

  private async construirContexto(
    prisma: Cliente,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ) {
    const [asignacion, periodo] = await Promise.all([
      prisma.asignacion_curso.findUnique({
        where: { id: asignacionCursoId },
        select: {
          docente_id: true,
          docente_componente: {
            select: { componente_curricular: { select: { area_curricular_id: true } } },
          },
          horario: {
            select: {
              seccion_grado_anio: {
                select: { anio_escolar_id: true, id: true },
              },
            },
          },
        },
      }),
      prisma.periodo_academico.findUnique({
        where: { id: periodoAcademicoId },
        select: { estado: true, anio_escolar_id: true, fecha_inicio: true, fecha_fin: true },
      }),
    ]);
    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    const anioEscolarId = asignacion.horario.seccion_grado_anio.anio_escolar_id;
    if (anioEscolarId !== periodo.anio_escolar_id) {
      throw new ConflictException(
        'La asignación de curso y el periodo académico pertenecen a años escolares distintos',
      );
    }

    const anio = await prisma.anio_escolar.findUnique({
      where: { id: anioEscolarId },
      select: {
        anio: true,
        configuracion_evaluacion: {
          select: {
            tipo_registro: true,
            equivalencia_nivel_logro: {
              select: {
                nivel_logro_id: true,
                valor_minimo: true,
                valor_maximo: true,
                nivel_logro: { select: { nombre: true, valor_ordinal: true } },
              },
            },
          },
        },
      },
    });
    if (!anio) {
      throw new NotFoundException('Año escolar no encontrado');
    }
    if (!anio.configuracion_evaluacion) {
      throw new BadRequestException('El año escolar no tiene configuración de evaluación');
    }

    return {
      asignacionCursoId,
      periodoAcademicoId,
      anioEscolarId,
      docenteId: asignacion.docente_id,
      areaCurricularId: asignacion.docente_componente.componente_curricular.area_curricular_id,
      seccionGradoAnioId: asignacion.horario.seccion_grado_anio.id,
      anio: anio.anio,
      periodoEstado: periodo.estado,
      periodoFechaInicio: periodo.fecha_inicio,
      periodoFechaFin: periodo.fecha_fin,
      tipoRegistro: anio.configuracion_evaluacion.tipo_registro,
      equivalencias: anio.configuracion_evaluacion.equivalencia_nivel_logro.map((fila) => ({
        nivelLogroId: fila.nivel_logro_id,
        nombre: fila.nivel_logro.nombre,
        valorOrdinal: fila.nivel_logro.valor_ordinal,
        valorMinimo: fila.valor_minimo,
        valorMaximo: fila.valor_maximo,
      })),
    };
  }

  private async matriculasConfirmadas(
    prisma: Cliente,
    seccionGradoAnioId: string,
  ): Promise<MatriculaConfirmada[]> {
    const filas = await prisma.matricula.findMany({
      where: { seccion_grado_anio_id: seccionGradoAnioId, estado: 'CONFIRMADA' },
      select: {
        id: true,
        estudiante: {
          select: {
            persona: { select: { nombres: true, apellido_paterno: true, apellido_materno: true } },
          },
        },
      },
    });
    return filas
      .map((fila) => {
        const persona = fila.estudiante.persona;
        const apellidos = [persona.apellido_paterno, persona.apellido_materno]
          .filter(Boolean)
          .join(' ');
        return { id: fila.id, estudiante: `${apellidos}, ${persona.nombres}` };
      })
      .sort((a, b) => a.estudiante.localeCompare(b.estudiante));
  }

  private async calcular(
    prisma: Cliente,
    contexto: ContextoConsolidacion,
  ): Promise<ConsolidacionNotasRespuesta> {
    const exigibles = await this.competenciasExigibles.consultar(contexto.asignacionCursoId);
    const [asignacionesArea, matriculas] = await Promise.all([
      prisma.asignacion_curso.findMany({
        where: {
          horario: {
            seccion_grado_anio_id: contexto.seccionGradoAnioId,
          },
          docente_componente: {
            componente_curricular: {
              area_curricular_id: contexto.areaCurricularId,
            },
          },
        },
        select: {
          id: true,
          docente_componente: {
            select: {
              componente_curricular: {
                select: { id: true, nombre: true, codigo: true },
              },
            docente: {
              select: {
                persona: { select: { nombres: true, apellido_paterno: true } },
              },
            },
            },
          },
        },
      }),
      this.matriculasConfirmadas(prisma, contexto.seccionGradoAnioId),
    ]);

    const asignacionesAreaIds =
      asignacionesArea.length > 0
        ? asignacionesArea.map((a) => a.id)
        : [contexto.asignacionCursoId];
    const docentesPorAsignacion = new Map(
      asignacionesArea.map((asignacion) => [
        asignacion.id,
        asignacion.docente_componente?.docente?.persona
          ? `${asignacion.docente_componente.docente.persona.nombres} ${asignacion.docente_componente.docente.persona.apellido_paterno}`
          : null,
      ]),
    );

    const [nodos, notasExistentes] = await Promise.all([
      prisma.entregable.findMany({
        where: {
          asignacion_curso_id: { in: asignacionesAreaIds },
          periodo_academico_id: contexto.periodoAcademicoId,
          fecha_eliminacion: null,
        },
        select: {
          id: true,
          titulo: true,
          estado: true,
          entregable_padre_id: true,
          competencia_id: true,
          peso_componente: true,
          asignacion_curso_id: true,
          asignacion_curso: {
            select: {
              docente_componente: {
                select: {
                  componente_curricular: {
                    select: { nombre: true, codigo: true },
                  },
                },
              },
            },
          },
          competencia: { select: { id: true, nombre: true } },
          entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
          other_entregable: { where: { fecha_eliminacion: null }, select: { id: true } },
          evidencia: {
            select: {
              id: true,
              matricula_id: true,
              estado: true,
              nota_original: true,
              nivel_logro_id: true,
              nivel_logro: { select: { nombre: true, valor_ordinal: true } },
            },
          },
        },
        orderBy: { fecha_creacion: 'asc' },
      }),
      prisma.nota_competencia_periodo.findMany({
        where: {
          periodo_academico_id: contexto.periodoAcademicoId,
          matricula_id: { in: matriculas.map((m) => m.id) },
        },
        include: { nivel_logro: true },
      }),
    ]);
    // La respuesta de Prisma siempre trae la asignación de cada hoja. El fallback conserva
    // compatibilidad con clientes de prueba/lecturas antiguas que no incluyen ese campo.
    const nodosTienenAsignacion = nodos.some((nodo) => nodo.asignacion_curso_id !== undefined);
    const sinCompetenciasEvaluables = nodosTienenAsignacion
      ? !nodos.some(
          (nodo) =>
            nodo.asignacion_curso_id === contexto.asignacionCursoId && nodo.competencia_id !== null,
        )
      : false;

    const notaIds = notasExistentes.map((n) => n.id).filter(Boolean);
    const auditLogs =
      notaIds.length > 0
        ? await prisma.log_auditoria.findMany({
            where: {
              entidad_id: { in: notaIds },
              accion: 'VALIDAR_NOTA_COMPETENCIA',
            },
            orderBy: { fecha_hora: 'desc' },
            include: {
              cuenta_usuario: {
                select: {
                  persona: {
                    select: { nombres: true, apellido_paterno: true, apellido_materno: true },
                  },
                },
              },
            },
          })
        : [];

    const mapaAudit = new Map<string, (typeof auditLogs)[0]>();
    for (const log of auditLogs) {
      if (log.entidad_id && !mapaAudit.has(log.entidad_id)) {
        mapaAudit.set(log.entidad_id, log);
      }
    }
    const mapaNotasExistentes = new Map(
      notasExistentes.map((n) => [`${n.matricula_id}:${n.competencia_id}`, n]),
    );

    const mapa = new Map(nodos.map((nodo) => [nodo.id, nodo as NodoEntregable]));
    const hojas = nodos.filter((nodo) => nodo.other_entregable.length === 0) as NodoEntregable[];
    // Competencias propias o heredadas del ancestro más cercano, e ids de los ancestros: una
    // exoneración ENTREGABLE sobre un padre también cubre sus hojas.
    const linaje = (nodo: NodoEntregable) => {
      const ancestroIds: string[] = [];
      const vistos = new Set<string>([nodo.id]);
      let actual: NodoEntregable | undefined = nodo;
      while (actual) {
        const padreId: string | null = actual.entregable_padre_id;
        if (!padreId || vistos.has(padreId)) {
          break;
        }
        vistos.add(padreId);
        ancestroIds.push(padreId);
        actual = mapa.get(padreId);
      }
      return { competencias: competenciasEfectivas(nodo, mapa), ancestroIds };
    };

    const obligatorias = new Set(exigibles.competencias.map((competencia) => competencia.id));
    const hojasEvaluables = hojas
      .filter((hoja) => hoja.estado !== estado_entregable.BORRADOR)
      .flatMap((hoja) => {
        // La misma nota aporta a cada competencia que evalúa la hoja
        const { competencias, ancestroIds } = linaje(hoja);
        return competencias
          .filter(({ id }) => obligatorias.has(id))
          .map(({ id }) => ({
            hoja,
            competenciaId: id,
            ancestroIds,
            // Cada competencia resuelve su propia exoneración
            clave: competencias.length > 1 ? `${hoja.id}:${id}` : hoja.id,
          }));
      });
    const coberturas = await this.exoneraciones.verificarCoberturasPorLote(prisma, {
      areaCurricularId: contexto.areaCurricularId,
      fechaInicio: contexto.periodoFechaInicio,
      fechaFin: contexto.periodoFechaFin,
      matriculaIds: matriculas.map((matricula) => matricula.id),
      hojas: hojasEvaluables.map((item) => ({
        id: item.hoja.id,
        clave: item.clave,
        competenciasIds: [item.competenciaId],
        ancestroIds: item.ancestroIds,
      })),
    });

    const resultados: ResultadoConsolidacion[] = [];
    for (const matricula of matriculas) {
      for (const competencia of exigibles.competencias) {
        const entregables = hojasEvaluables
          .filter((item) => item.competenciaId === competencia.id)
          .map(({ hoja, clave }) => ({
            hoja,
            evidencias: hoja.evidencia.filter((item) => item.matricula_id === matricula.id),
            cobertura: coberturas.get(claveCobertura(matricula.id, clave)) ?? {
              resultado: 'NO_APLICA' as const,
              motivo: 'No existe una autorización vigente aplicable',
            },
          }));
        const noVerificables = entregables.filter(
          (item) => item.cobertura.resultado === 'NO_VERIFICABLE',
        );
        const aplicables = entregables.filter((item) => item.cobertura.resultado !== 'APLICA');
        const exigidas = aplicables.filter((item) => item.cobertura.resultado === 'NO_APLICA');
        const calificadas = exigidas.flatMap((item) =>
          item.evidencias
            .filter((evidencia) => evidenciaCalificada(evidencia, contexto.tipoRegistro))
            .map((evidencia) => ({ evidencia, peso: Number(item.hoja.peso_componente) })),
        );
        const hojasPendientes = exigidas
          .filter(
            (item) =>
              !item.evidencias.some((evidencia) =>
                evidenciaCalificada(evidencia, contexto.tipoRegistro),
              ),
          )
          .map(({ hoja }) => ({ id: hoja.id, titulo: hoja.titulo, estado: hoja.estado }));
        const faltantes: string[] = [];
        const estado: EstadoConsolidacion = noVerificables.length
          ? 'NO_VERIFICABLE'
          : aplicables.length === 0 && entregables.length > 0
            ? 'EXONERADO_SIN_NOTA'
            : hojasPendientes.length > 0
              ? 'PENDIENTE'
              : !entregables.length
                ? 'NO_TRABAJADA'
              : 'CALIFICADO';
        const calculo =
          contexto.tipoRegistro === tipo_registro.CUANTITATIVO && estado === 'CALIFICADO'
            ? consolidarPromedioNumericoPonderado(
                calificadas.map((item) => ({
                  valor: item.evidencia.nota_original!,
                  peso: item.peso,
                })),
                contexto.equivalencias,
              )
            : null;
        const cualitativo =
          contexto.tipoRegistro === tipo_registro.CUALITATIVO && estado === 'CALIFICADO'
            ? consolidarPromedioCualitativoPonderado(
                calificadas
                  .filter((item) => item.evidencia.nivel_logro)
                  .map((item) => ({
                    nivel: {
                      id: item.evidencia.nivel_logro_id!,
                      nombre: item.evidencia.nivel_logro!.nombre,
                    },
                    peso: item.peso,
                  })),
              )
            : null;
        const nivelSugerido = calculo
          ? {
              id: calculo.equivalencia.nivelLogroId,
              nombre: calculo.equivalencia.nombre,
              valorOrdinal: calculo.equivalencia.valorOrdinal,
            }
          : cualitativo
            ? {
                id: cualitativo.nivel.id,
                nombre: cualitativo.nivel.nombre,
                valorOrdinal: cualitativo.valorOrdinal,
              }
            : null;

        const notaExistente = mapaNotasExistentes.get(`${matricula.id}:${competencia.id}`);
        const audit = notaExistente ? mapaAudit.get(notaExistente.id) : undefined;
        let observacionPersistida: string | null = null;
        let docenteValidador: string | null = null;
        let fechaValidacion: Date | null = null;

        if (audit?.datos_despues && typeof audit.datos_despues === 'object') {
          const dd = audit.datos_despues as { observacion?: string };
          observacionPersistida = dd.observacion ?? null;
          if (audit.cuenta_usuario?.persona) {
            const p = audit.cuenta_usuario.persona;
            docenteValidador =
              `${p.apellido_paterno} ${p.apellido_materno ?? ''}, ${p.nombres}`.trim();
          }
          fechaValidacion = audit.fecha_hora;
        }

        const aportes: AporteEvidenciaConsolidacion[] = [];
        for (const { hoja, evidencias } of entregables) {
          const cursoNom =
            hoja.asignacion_curso?.docente_componente?.componente_curricular?.nombre ?? 'Curso';
          for (const ev of evidencias) {
            if (evidenciaCalificada(ev, contexto.tipoRegistro)) {
              let lvlNombre: string | null = null;
              if (
                contexto.tipoRegistro === tipo_registro.CUANTITATIVO &&
                ev.nota_original !== null &&
                ev.nota_original !== undefined
              ) {
                // Se convierte la nota redondeada, la misma que se muestra (10.5 → 11)
                const eq = clasificarPromedio(
                  redondearNota(ev.nota_original),
                  contexto.equivalencias,
                );
                lvlNombre =
                  eq?.nombre?.toUpperCase() ?? ev.nivel_logro?.nombre?.toUpperCase() ?? null;
              } else if (ev.nivel_logro?.nombre) {
                lvlNombre = ev.nivel_logro.nombre.toUpperCase();
              }
              aportes.push({
                cursoId: hoja.asignacion_curso_id ?? '',
                cursoNombre: cursoNom,
                docenteNombre: docentesPorAsignacion.get(hoja.asignacion_curso_id ?? '') ?? null,
                entregableId: hoja.id,
                entregableTitulo: hoja.titulo,
                notaNumerica:
                  ev.nota_original !== null && ev.nota_original !== undefined
                    ? Number(ev.nota_original)
                    : null,
                nivelLogro: lvlNombre,
              });
            }
          }
        }

        // Identificar los niveles de logro alcanzados en cada evidencia calificada para detectar empates
        const frecuenciasNiveles: Record<string, number> = { AD: 0, A: 0, B: 0, C: 0 };
        let totalEvidenciasConNivel = 0;

        for (const ap of aportes) {
          if (ap.nivelLogro && ap.nivelLogro in frecuenciasNiveles) {
            frecuenciasNiveles[ap.nivelLogro]++;
            totalEvidenciasConNivel++;
          }
        }

        const maxFreq = Math.max(
          frecuenciasNiveles.AD,
          frecuenciasNiveles.A,
          frecuenciasNiveles.B,
          frecuenciasNiveles.C,
        );
        const empatados = ['AD', 'A', 'B', 'C'].filter(
          (k) => frecuenciasNiveles[k] === maxFreq && maxFreq > 0,
        );
        const esEmpateBimodal = totalEvidenciasConNivel > 1 && empatados.length > 1;

        let estadoFinal: EstadoConsolidacion = estado;
        let nivelOficial =
          estado === 'PENDIENTE'
            ? null
            : notaExistente?.nivel_logro
              ? {
                  id: notaExistente.nivel_logro_id!,
                  nombre: notaExistente.nivel_logro.nombre,
                  valorOrdinal: notaExistente.nivel_logro.valor_ordinal,
                }
              : nivelSugerido;

        if (esEmpateBimodal) {
          if (notaExistente?.nivel_logro) {
            estadoFinal = 'CALIFICADO';
            nivelOficial = {
              id: notaExistente.nivel_logro_id!,
              nombre: notaExistente.nivel_logro.nombre,
              valorOrdinal: notaExistente.nivel_logro.valor_ordinal,
            };
          } else {
            estadoFinal = hojasPendientes.length === 0 ? 'CALIFICADO' : 'PENDIENTE';
            nivelOficial = nivelSugerido;
            faltantes.push('EMPATE_SIN_RESOLVER');
          }
        }

        const esValidacionManual =
          Boolean(audit) ||
          (notaExistente?.nivel_logro !== null &&
            notaExistente?.nivel_logro !== undefined &&
            nivelSugerido !== null &&
            nivelSugerido.id !== notaExistente?.nivel_logro_id);

        resultados.push({
          matriculaId: matricula.id,
          estudiante: matricula.estudiante,
          competenciaId: competencia.id,
          competencia: competencia.nombre,
          estado: estadoFinal,
          entregablesAplicables: aplicables.length,
          evidenciasCalificadas: calificadas.length,
          evidenciasPendientes: hojasPendientes.length,
          exoneraciones: entregables.length - aplicables.length,
          promedioExacto:
            estadoFinal === 'CALIFICADO'
              ? (calculo?.promedioExacto.toString() ??
                cualitativo?.promedioExacto.toString() ??
                null)
              : null,
          promedioMostrado:
            estadoFinal === 'CALIFICADO' ? (calculo?.promedioMostrado ?? null) : null,
          nivelLogro: nivelOficial,
          nivelLogroSugerido: esEmpateBimodal ? null : nivelSugerido,
          esValidacionManual,
          observacion: observacionPersistida,
          docenteValidador,
          fechaValidacion,
          completo:
            (estadoFinal === 'CALIFICADO' ||
              estadoFinal === 'EXONERADO_SIN_NOTA' ||
              estadoFinal === 'NO_TRABAJADA') &&
            !faltantes.length,
          faltantes,
          hojasPendientes,
          hojasNoVerificables: noVerificables.map(({ hoja, cobertura }) => ({
            id: hoja.id,
            titulo: hoja.titulo,
            motivo: cobertura.motivo,
          })),
          aportes,
        });
      }
    }

    const estadosContenido = await prisma.estado_asignacion_periodo.findMany({
      where: {
        asignacion_curso_id: { in: asignacionesArea.map((a) => a.id) },
        periodo_academico_id: contexto.periodoAcademicoId,
      },
      select: { asignacion_curso_id: true, estado: true },
    });
    const mapaEstadosContenido = new Map(
      estadosContenido.map((estado) => [estado.asignacion_curso_id, estado.estado]),
    );
    const cursosArea = asignacionesArea.map((a) => ({
      id: a.id,
      nombre: a.docente_componente?.componente_curricular?.nombre ?? 'Curso',
      codigo: a.docente_componente?.componente_curricular?.codigo ?? '',
      docente: a.docente_componente?.docente?.persona
        ? `${a.docente_componente.docente.persona.nombres} ${a.docente_componente.docente.persona.apellido_paterno}`
        : null,
      estadoContenido:
        mapaEstadosContenido.get(a.id) ?? estado_asignacion_periodo_enum.EN_PROCESO,
    }));

    return {
      asignacionCursoId: contexto.asignacionCursoId,
      periodoAcademicoId: contexto.periodoAcademicoId,
      anioEscolarId: contexto.anioEscolarId,
      anio: contexto.anio,
      tipoRegistro: contexto.tipoRegistro,
      periodoEstado: contexto.periodoEstado,
      resultados,
      notasPersistidas: 0,
      completo:
        sinCompetenciasEvaluables ||
        (exigibles.estadoConfiguracion !== 'INCOMPLETA' &&
          resultados.every((resultado) => resultado.completo)),
      sinCompetenciasEvaluables,
      observaciones: [
        ...exigibles.observaciones,
        ...(exigibles.estadoConfiguracion === 'NO_EVALUABLE'
          ? []
          : resultados.some((resultado) => resultado.faltantes.length)
            ? ['Hay competencias exigibles sin hojas evaluables']
            : []),
      ],
      origen: 'CALCULADO',
      cursosArea,
      contenidoAreaCompleto:
        cursosArea.length > 0 &&
        cursosArea.every((curso) => curso.estadoContenido === estado_asignacion_periodo_enum.FINALIZADO),
    };
  }

  private estadoPersistido(estado: EstadoConsolidacion): estado_resultado_competencia {
    return estado_resultado_competencia[estado];
  }

  private estadoRespuesta(estado: estado_resultado_competencia): EstadoConsolidacion {
    return estado as EstadoConsolidacion;
  }
}
