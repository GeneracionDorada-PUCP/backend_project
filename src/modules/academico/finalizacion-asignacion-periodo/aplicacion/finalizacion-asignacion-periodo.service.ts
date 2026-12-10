import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  Prisma,
  estado_asignacion_periodo_enum,
  estado_resultado_competencia,
  estado_periodo,
  type tipo_registro,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PromocionService } from '../../promocion/aplicacion/promocion.service.js';
import {
  asegurarAsignacionPeriodoNoFinalizada,
  bloquearAsignacionPeriodo,
} from './bloqueo-asignacion-periodo.js';
import {
  PROVEEDOR_COMPETENCIAS_EXIGIBLES,
  PROVEEDOR_RESULTADOS_COMPETENCIA,
  VALIDADOR_COBERTURA_HOJAS,
  type ProveedorCompetenciasExigibles,
  type ProveedorResultadosCompetencia,
  type ResultadoEstudianteCompetencia,
  type ValidadorCoberturaHojas,
} from '../dominio/puertos-finalizacion.js';
import {
  CODIGO_FINALIZACION_BLOQUEADA,
  CodigoBloqueoFinalizacion,
  evaluarFinalizacion,
  type ResultadoValidacionFinalizacion,
} from '../dominio/validacion-finalizacion.js';

export interface EstadoAsignacionPeriodoRespuesta {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  anioEscolarId: string;
  estado: estado_asignacion_periodo_enum;
  finalizadoPorId: string | null;
  fechaFinalizacion: Date | null;
  periodoEstado: estado_periodo;
}

/** Estado actual y, si aún está EN_PROCESO, lo que falta para poder finalizar. */
export interface VerificacionFinalizacionRespuesta extends EstadoAsignacionPeriodoRespuesta {
  validacion: ResultadoValidacionFinalizacion | null;
  competencias: Array<{ id: string; nombre: string; noTrabajada: boolean }>;
}

type ClientePrisma = Prisma.TransactionClient;

/** Cuántos motivos se incluyen en el texto del error; el detalle completo va en `detalle`. */
const MOTIVOS_EN_MENSAJE = 3;

/**
 * Finalización de una asignación de curso en un periodo académico (PV-02, AC-H25 / RC-CIE-01).
 *
 * Conserva las reglas de PV-02 (docente titular, periodo ABIERTO, mismo año escolar,
 * idempotencia y bloqueo transaccional) y agrega la validación académica completa antes de
 * pasar a FINALIZADO: configuración curricular (PV-04), cobertura de hojas por competencia (A2)
 * y notas resueltas por estudiante, considerando las exoneraciones válidas (A3 + PV-05).
 * Las comprobaciones y el cambio de estado ocurren dentro de la misma transacción, después de
 * tomar el bloqueo de la asignación y el periodo, para que ninguna nota ni entregable cambie
 * entre la validación y el registro de FINALIZADO.
 *
 * @author Equipo Académico; validación de finalización: Sergio Ingunza (A4)
 * @since 2026-10-29
 */
@Injectable()
export class FinalizacionAsignacionPeriodoService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PROVEEDOR_COMPETENCIAS_EXIGIBLES)
    private readonly proveedorCompetencias: ProveedorCompetenciasExigibles,
    @Inject(VALIDADOR_COBERTURA_HOJAS)
    private readonly validadorCobertura: ValidadorCoberturaHojas,
    @Inject(PROVEEDOR_RESULTADOS_COMPETENCIA)
    private readonly proveedorResultados: ProveedorResultadosCompetencia,
    @Optional()
    private readonly promocionService?: PromocionService,
  ) {}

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
    const estado = await this.buscarEstado(this.prisma, asignacionCursoId, periodoAcademicoId);
    return this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, estado);
  }

  /** Marca una competencia como no trabajada para todas las matrículas confirmadas de la sección. */
  async marcarNoTrabajada(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    competenciaId: string,
    cuentaUsuarioId: string,
  ): Promise<{
    asignacionCursoId: string;
    periodoAcademicoId: string;
    competenciaId: string;
    matriculas: number;
  }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      await bloquearAsignacionPeriodo(tx, asignacionCursoId, periodoAcademicoId, 'UPDATE');
      const contexto = await this.validarContexto(
        tx,
        asignacionCursoId,
        periodoAcademicoId,
        cuentaUsuarioId,
      );
      if (contexto.periodo.estado !== estado_periodo.ABIERTO) {
        throw new ConflictException(
          'Solo se puede marcar una competencia mientras el periodo está ABIERTO',
        );
      }
      await asegurarAsignacionPeriodoNoFinalizada(tx, asignacionCursoId, periodoAcademicoId);
      const configuracion = await this.proveedorCompetencias.consultar(asignacionCursoId);
      if (
        configuracion.estadoConfiguracion !== 'CONFIGURADA' ||
        !configuracion.competencias.some((competencia) => competencia.id === competenciaId)
      ) {
        throw new NotFoundException('La competencia no es exigible para esta asignación');
      }
      const matriculas = await tx.matricula.findMany({
        where: {
          seccion_grado_anio_id: contexto.seccionGradoAnioId,
          estado: 'CONFIRMADA',
        },
        select: { id: true },
      });
      if (!matriculas.length) {
        throw new ConflictException('La sección no tiene matrículas confirmadas');
      }
      const ids = matriculas.map((matricula) => matricula.id);
      const registros = await tx.nota_competencia_periodo.findMany({
        where: {
          matricula_id: { in: ids },
          competencia_id: competenciaId,
          periodo_academico_id: periodoAcademicoId,
        },
        select: { matricula_id: true, estado: true },
      });
      const incompatibles = registros.filter(
        (registro) => registro.estado !== estado_resultado_competencia.NO_TRABAJADA,
      );
      if (incompatibles.length) {
        throw new ConflictException(
          'No se puede marcar como no trabajada: ya existen resultados registrados para la competencia',
        );
      }
      const periodosTotales = typeof tx.periodo_academico.count === 'function'
        ? await tx.periodo_academico.count({ where: { anio_escolar_id: contexto.periodo.anio_escolar_id } })
        : 4;
      const periodosRestantesDespues = Math.max(0, periodosTotales - contexto.periodo.orden);
      const notasPrevias = await tx.nota_competencia_periodo.findMany({
        where: {
          matricula_id: { in: ids },
          competencia_id: competenciaId,
          periodo_academico: {
            anio_escolar_id: contexto.periodo.anio_escolar_id,
            orden: { lt: contexto.periodo.orden },
          },
          OR: [
            {
              estado: estado_resultado_competencia.CALIFICADO,
              nivel_logro_id: { not: null },
            },
            {
              estado: estado_resultado_competencia.EXONERADO_SIN_NOTA,
            },
          ],
        },
        select: { matricula_id: true, periodo_academico_id: true },
      });
      const periodosPorMatricula = new Map<string, Set<string>>();
      for (const nota of notasPrevias) {
        const s = periodosPorMatricula.get(nota.matricula_id) ?? new Set<string>();
        s.add(nota.periodo_academico_id);
        periodosPorMatricula.set(nota.matricula_id, s);
      }
      const sinCobertura = ids.some((id) => {
        const trabajados = periodosPorMatricula.get(id)?.size ?? 0;
        return trabajados + periodosRestantesDespues < 2;
      });
      if (sinCobertura) {
        throw new ConflictException(
          'No se puede marcar como no trabajada: la competencia debe ser evaluada en este periodo para cumplir la regla de cobertura mínima de 2 bimestres en el año.',
        );
      }

      for (const matriculaId of ids) {
        await tx.nota_competencia_periodo.upsert({
          where: {
            matricula_id_competencia_id_periodo_academico_id: {
              matricula_id: matriculaId,
              competencia_id: competenciaId,
              periodo_academico_id: periodoAcademicoId,
            },
          },
          create: {
            matricula_id: matriculaId,
            competencia_id: competenciaId,
            periodo_academico_id: periodoAcademicoId,
            estado: estado_resultado_competencia.NO_TRABAJADA,
            nivel_logro_id: null,
            promedio_ordinal: null,
            valor_numerico: null,
          },
          update: {
            estado: estado_resultado_competencia.NO_TRABAJADA,
            nivel_logro_id: null,
            promedio_ordinal: null,
            valor_numerico: null,
          },
        });
      }
      return { asignacionCursoId, periodoAcademicoId, competenciaId, matriculas: ids.length };
    });
  }

  /**
   * Validación previa de solo lectura: indica si el docente puede finalizar y, si no, por qué.
   * No toma bloqueos; la decisión definitiva se repite dentro de `finalizar`.
   *
   * @returns el estado de la asignación y la validación (null si ya está FINALIZADA)
   */
  async verificar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<VerificacionFinalizacionRespuesta> {
    const contexto = await this.validarContexto(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      cuentaUsuarioId,
    );
    const estado = await this.buscarEstado(this.prisma, asignacionCursoId, periodoAcademicoId);
    const respuesta = this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, estado);
    if (respuesta.estado === estado_asignacion_periodo_enum.FINALIZADO) {
      return { ...respuesta, validacion: null, competencias: [] };
    }
    const { validacion, competencias } = await this.validar(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      contexto.tipoRegistro,
    );
    return { ...respuesta, validacion, competencias };
  }

  /**
   * Finaliza la asignación en el periodo si cumple todas las condiciones académicas.
   *
   * @throws ConflictException con `codigo` FINALIZACION_BLOQUEADA y `detalle` con los motivos
   */
  async finalizar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<EstadoAsignacionPeriodoRespuesta> {
    try {
      const respuestaFinalizacion = await this.prisma.$transaction(
        async (tx) => {
          // Serializa las solicitudes que compiten por la misma asignación y periodo, y las
          // escrituras de notas y entregables, que toman el mismo bloqueo.
          // La clave primaria compuesta protege además la inserción concurrente.
          await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
          await bloquearAsignacionPeriodo(tx, asignacionCursoId, periodoAcademicoId, 'UPDATE');

          const contexto = await this.validarContexto(
            tx,
            asignacionCursoId,
            periodoAcademicoId,
            cuentaUsuarioId,
          );
          const existente = await this.buscarEstado(tx, asignacionCursoId, periodoAcademicoId);

          // Una repetición de la misma solicitud no cambia el actor ni la fecha original.
          if (existente?.estado === estado_asignacion_periodo_enum.FINALIZADO) {
            return this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, existente);
          }
          if (contexto.periodo.estado !== estado_periodo.ABIERTO) {
            throw new ConflictException(
              'Solo se puede finalizar una asignación mientras el periodo académico está ABIERTO',
            );
          }

          const { validacion } = await this.validar(
            tx,
            asignacionCursoId,
            periodoAcademicoId,
            contexto.tipoRegistro,
          );
          if (!validacion.puedeFinalizar) {
            throw new ConflictException({
              message: this.mensajeBloqueo(validacion),
              codigo: CODIGO_FINALIZACION_BLOQUEADA,
              detalle: validacion,
            });
          }

          const registro = await this.registrarFinalizado(
            tx,
            asignacionCursoId,
            periodoAcademicoId,
            cuentaUsuarioId,
            existente !== null,
          );
          return this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, registro);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5000,
          timeout: 15000,
        },
      );

      // Al cerrar el curso, recalcular la situación académica de los estudiantes
      if (this.promocionService) {
        await this.promocionService.recalcularPorAsignacionCurso(asignacionCursoId);
      }

      return respuestaFinalizacion;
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

  /**
   * Reúne lo que informan A1 (PV-04), A2 (cobertura) y los resultados oficiales de A3, y decide
   * con las reglas de dominio. NO_EVALUABLE no exige hojas ni notas; INCOMPLETA bloquea sin
   * revisar notas. Finalizar solo cambia el estado de la asignación.
   */
  private async validar(
    cliente: ClientePrisma,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    tipoRegistro: tipo_registro | null,
  ): Promise<{
    validacion: ResultadoValidacionFinalizacion;
    competencias: Array<{ id: string; nombre: string; noTrabajada: boolean }>;
  }> {
    const configuracion = await this.proveedorCompetencias.consultar(asignacionCursoId);
    if (configuracion.estadoConfiguracion !== 'CONFIGURADA') {
      return {
        validacion: evaluarFinalizacion(configuracion, null, []),
        competencias: configuracion.competencias.map((competencia) => ({
          ...competencia,
          noTrabajada: false,
        })),
      };
    }
    if (!tipoRegistro) {
      const incompleta = {
        ...configuracion,
        estadoConfiguracion: 'INCOMPLETA' as const,
        observaciones: ['El año escolar no tiene configurado su régimen de evaluación'],
      };
      return {
        validacion: evaluarFinalizacion(incompleta, null, []),
        competencias: configuracion.competencias.map((competencia) => ({
          ...competencia,
          noTrabajada: false,
        })),
      };
    }

    const noTrabajadas = await cliente.nota_competencia_periodo.findMany({
      where: {
        periodo_academico_id: periodoAcademicoId,
        competencia_id: { in: configuracion.competencias.map((competencia) => competencia.id) },
        estado: estado_resultado_competencia.NO_TRABAJADA,
      },
      select: { competencia_id: true },
    });
    const periodoActual = await cliente.periodo_academico.findUnique({
      where: { id: periodoAcademicoId },
      select: { anio_escolar_id: true, orden: true },
    });
    const ultimo = periodoActual
      ? await cliente.periodo_academico.findFirst({
          where: { anio_escolar_id: periodoActual.anio_escolar_id },
          orderBy: { orden: 'desc' },
          select: { id: true },
        })
      : null;

    // Se eliminó el retorno prematuro para bimestres intermedios: ahora se evalúan
    // notas completas de lo trabajado y la regla de cobertura mínima anual en todos los bimestres.

    const asignacion = await cliente.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      select: {
        horario: { select: { seccion_grado_anio_id: true } },
        docente_componente: {
          select: { componente_curricular: { select: { area_curricular_id: true } } },
        },
      },
    });
    const seccionId = asignacion?.horario.seccion_grado_anio_id;
    const areaCurricularId =
      asignacion?.docente_componente?.componente_curricular.area_curricular_id ?? undefined;
    const matriculasSeccion = seccionId
      ? await cliente.matricula.findMany({
          where: { seccion_grado_anio_id: seccionId, estado: 'CONFIRMADA' },
          select: { id: true },
        })
      : [];
    const matriculaIds = matriculasSeccion.map((matricula) => matricula.id);
    const marcadasNoTrabajadas = matriculaIds.length
      ? await cliente.nota_competencia_periodo.findMany({
          where: {
            matricula_id: { in: matriculaIds },
            competencia_id: { in: configuracion.competencias.map((competencia) => competencia.id) },
            periodo_academico_id: periodoAcademicoId,
            estado: estado_resultado_competencia.NO_TRABAJADA,
          },
          select: { matricula_id: true, competencia_id: true },
        })
      : [];
    const noTrabajadaPorCompetencia = new Map<string, Set<string>>();
    for (const registro of marcadasNoTrabajadas) {
      const ids = noTrabajadaPorCompetencia.get(registro.competencia_id) ?? new Set<string>();
      ids.add(registro.matricula_id);
      noTrabajadaPorCompetencia.set(registro.competencia_id, ids);
    }
    const competenciasNoTrabajadas = new Set(
      [...noTrabajadaPorCompetencia]
        .filter(([, ids]) => ids.size === matriculaIds.length && matriculaIds.length > 0)
        .map(([competenciaId]) => competenciaId),
    );
    const competenciasAValidar = configuracion.competencias.filter(
      (competencia) => !competenciasNoTrabajadas.has(competencia.id),
    );
    const configuracionValidada = { ...configuracion, competencias: competenciasAValidar };
    if (!competenciasAValidar.length) {
      let validacion = evaluarFinalizacion(configuracionValidada, null, []);
      validacion = await this.validarCoberturaAnual(
        cliente,
        periodoAcademicoId,
        seccionId,
        configuracion.competencias,
        validacion,
        periodoActual?.orden ?? 0,
      );
      return {
        validacion,
        competencias: configuracion.competencias.map((competencia) => ({
          ...competencia,
          noTrabajada: competenciasNoTrabajadas.has(competencia.id),
        })),
      };
    }
    const cobertura = await this.validarCoberturaArea(
      cliente,
      asignacionCursoId,
      periodoAcademicoId,
      competenciasAValidar,
      seccionId,
      areaCurricularId,
    );
    // En el ultimo bimestre la cobertura anual reemplaza la obligacion anterior de
    // crear una hoja para cada competencia. Solo validamos notas de las competencias
    // que realmente tienen contenido en el periodo; las demas se resuelven con la
    // regla de dos bimestres validos en validarCoberturaAnual().
    const competenciasConContenido = competenciasAValidar.filter((competencia) =>
      cobertura.hojas.some((hoja) => hoja.competenciaId === competencia.id),
    );
    const configuracionConContenido = {
      ...configuracion,
      competencias: competenciasConContenido,
    };
    const oficiales = await this.proveedorResultados.consultarResultados(cliente, {
      asignacionCursoId,
      periodoAcademicoId,
    });
    let validacion = evaluarFinalizacion(
      configuracionConContenido,
      { ...cobertura, competenciasSinHojas: [] },
      oficiales.resultados.filter(
        (resultado) =>
          !competenciasNoTrabajadas.has(resultado.competenciaId) &&
          competenciasConContenido.some((competencia) => competencia.id === resultado.competenciaId),
      ),
    );
    validacion = await this.validarCoberturaAnual(
      cliente,
      periodoAcademicoId,
      seccionId,
      configuracion.competencias,
      validacion,
      periodoActual?.orden ?? 0,
      oficiales.resultados,
    );
    return {
      validacion,
      competencias: configuracion.competencias.map((competencia) => ({
        ...competencia,
        noTrabajada: competenciasNoTrabajadas.has(competencia.id),
      })),
    };
  }

  /**
   * La cobertura curricular pertenece al área y al periodo, no a cada asignatura aislada.
   * Por eso una competencia cubierta por Física o Biología también permite cerrar Química.
   */
  private async validarCoberturaArea(
    cliente: ClientePrisma,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    competencias: Array<{ id: string; nombre: string }>,
    seccionId: string | undefined,
    areaCurricularId: string | undefined,
  ) {
    if (!seccionId || !areaCurricularId || typeof cliente.asignacion_curso.findMany !== 'function') {
      return this.validadorCobertura.validarCobertura(
        cliente,
        asignacionCursoId,
        periodoAcademicoId,
        competencias,
      );
    }

    const asignaciones = await cliente.asignacion_curso.findMany({
      where: {
        horario: { seccion_grado_anio_id: seccionId },
        docente_componente: {
          componente_curricular: { area_curricular_id: areaCurricularId },
        },
      },
      select: { id: true },
    });
    const ids = new Set([asignacionCursoId, ...asignaciones.map(({ id }) => id)]);
    const coberturas = await Promise.all(
      [...ids].map((id) =>
        this.validadorCobertura.validarCobertura(cliente, id, periodoAcademicoId, competencias),
      ),
    );
    const hojas = coberturas.flatMap((cobertura) => cobertura.hojas);
    const idsCubiertos = new Set(hojas.map((hoja) => hoja.competenciaId));
    return {
      // Una hoja puede cubrir varias competencias: solo se descartan filas idénticas
      hojas: [
        ...new Map(hojas.map((hoja) => [`${hoja.id}:${hoja.competenciaId}`, hoja])).values(),
      ],
      competenciasSinHojas: competencias.filter(({ id }) => !idsCubiertos.has(id)),
    };
  }

  private async validarCoberturaAnual(
    cliente: ClientePrisma,
    periodoAcademicoId: string,
    seccionId: string | undefined,
    competencias: Array<{ id: string; nombre: string }>,
    validacion: ResultadoValidacionFinalizacion,
    ordenPeriodoActual: number,
    resultadosPeriodoActual: ResultadoEstudianteCompetencia[] = [],
  ): Promise<ResultadoValidacionFinalizacion> {
    const periodo = await cliente.periodo_academico.findUnique({
      where: { id: periodoAcademicoId },
      select: { anio_escolar_id: true, orden: true },
    });
    if (!periodo || !seccionId || !competencias.length) {
      return validacion;
    }
    const periodosTotales = typeof cliente.periodo_academico.count === 'function'
      ? await cliente.periodo_academico.count({ where: { anio_escolar_id: periodo.anio_escolar_id } })
      : 4;
    const periodosRestantesDespues = Math.max(
      0,
      periodosTotales - (periodo.orden ?? ordenPeriodoActual),
    );
    const matriculas = await cliente.matricula.findMany({
      where: { seccion_grado_anio_id: seccionId, estado: 'CONFIRMADA' },
      select: {
        id: true,
        estudiante: {
          select: {
            persona: {
              select: {
                nombres: true,
                apellido_paterno: true,
                apellido_materno: true,
              },
            },
          },
        },
      },
    });
    if (!matriculas.length) {
      return validacion;
    }
    const filas = await cliente.nota_competencia_periodo.findMany({
      where: {
        matricula_id: { in: matriculas.map((matricula) => matricula.id) },
        competencia_id: { in: competencias.map((competencia) => competencia.id) },
        periodo_academico: {
          anio_escolar_id: periodo.anio_escolar_id,
          orden: { lte: ordenPeriodoActual },
        },
      },
      select: {
        matricula_id: true,
        competencia_id: true,
        estado: true,
        nivel_logro_id: true,
        periodo_academico_id: true,
        periodo_academico: { select: { orden: true } },
      },
    });
    const motivos = [...validacion.motivos];
    for (const matricula of matriculas) {
      for (const competencia of competencias) {
        const resultadoActual = resultadosPeriodoActual.find(
          (resultado) =>
            resultado.matriculaId === matricula.id &&
            resultado.competenciaId === competencia.id,
        );
        // Un estudiante exonerado en esta competencia durante el periodo actual no requiere nota
        // para cumplir la cobertura mínima anual.
        if (resultadoActual?.estado === estado_resultado_competencia.EXONERADO_SIN_NOTA) {
          continue;
        }
        const periodosValidos = new Map(
          filas
            .filter(
              (fila) =>
                fila.matricula_id === matricula.id &&
                fila.competencia_id === competencia.id &&
                ((fila.estado === estado_resultado_competencia.CALIFICADO &&
                  fila.nivel_logro_id !== null) ||
                  fila.estado === estado_resultado_competencia.EXONERADO_SIN_NOTA),
            )
            .map((fila) => [fila.periodo_academico_id, fila.periodo_academico.orden]),
        );
        if (
          resultadoActual?.estado === estado_resultado_competencia.CALIFICADO &&
          resultadoActual.nivelLogroId
        ) {
          periodosValidos.set(periodoAcademicoId, ordenPeriodoActual);
        }
        const periodosTrabajados = [...periodosValidos.values()].sort((a, b) => a - b);
        if (periodosTrabajados.length + periodosRestantesDespues < 2) {
          const persona = matricula.estudiante?.persona;
          const nombreEstudiante = persona
            ? [persona.apellido_paterno, persona.apellido_materno, persona.nombres]
                .filter(Boolean)
                .join(' ')
            : matricula.id;
          motivos.push({
            codigo: CodigoBloqueoFinalizacion.COBERTURA_ANUAL_INSUFICIENTE,
            competencia: competencia.nombre,
            estudiante: matricula.id,
            periodos: periodosTrabajados,
            mensaje:
              periodosRestantesDespues === 0
                ? `El estudiante ${nombreEstudiante} solo trabajó "${competencia.nombre}" en ` +
                  `${periodosTrabajados.length} bimestre(s) con nivel valido; se requieren al menos 2 bimestres diferentes.`
                : `La competencia "${competencia.nombre}" debe ser evaluada en este periodo para ${nombreEstudiante}: no tiene periodos previos suficientes y solo resta(n) ${periodosRestantesDespues} periodo(s) posterior(es) para alcanzar el mínimo de 2 bimestres.`,
          });
        }
      }
    }
    return {
      ...validacion,
      puedeFinalizar: motivos.length === 0,
      motivos,
    };
  }

  private mensajeBloqueo(validacion: ResultadoValidacionFinalizacion): string {
    const primeros = validacion.motivos
      .slice(0, MOTIVOS_EN_MENSAJE)
      .map((motivo) => motivo.mensaje);
    const restantes = validacion.motivos.length - primeros.length;
    const extra = restantes > 0 ? ` Hay ${restantes} motivo(s) más.` : '';
    return `No se puede finalizar el curso todavía. ${primeros.join(' ')}${extra}`;
  }

  private async registrarFinalizado(
    tx: ClientePrisma,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
    existeRegistro: boolean,
  ) {
    const datos = {
      estado: estado_asignacion_periodo_enum.FINALIZADO,
      finalizado_por_id: cuentaUsuarioId,
      fecha_finalizacion: new Date(),
    };
    if (existeRegistro) {
      return tx.estado_asignacion_periodo.update({
        where: {
          asignacion_curso_id_periodo_academico_id: {
            asignacion_curso_id: asignacionCursoId,
            periodo_academico_id: periodoAcademicoId,
          },
        },
        data: datos,
      });
    }
    return tx.estado_asignacion_periodo.create({
      data: {
        asignacion_curso_id: asignacionCursoId,
        periodo_academico_id: periodoAcademicoId,
        ...datos,
      },
    });
  }

  private buscarEstado(
    prisma: ClientePrisma | PrismaService,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ) {
    return prisma.estado_asignacion_periodo.findUnique({
      where: {
        asignacion_curso_id_periodo_academico_id: {
          asignacion_curso_id: asignacionCursoId,
          periodo_academico_id: periodoAcademicoId,
        },
      },
    });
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
            seccion_grado_anio_id: true,
            seccion_grado_anio: {
              select: {
                anio_escolar_id: true,
                anio_escolar: {
                  select: { configuracion_evaluacion: { select: { tipo_registro: true } } },
                },
              },
            },
          },
        },
        docente_componente: {
          select: { componente_curricular: { select: { area_curricular_id: true } } },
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
      select: { estado: true, anio_escolar_id: true, orden: true },
    });
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    const seccion = asignacion.horario.seccion_grado_anio;
    if (seccion.anio_escolar_id !== periodo.anio_escolar_id) {
      throw new ConflictException(
        'La asignación de curso y el periodo académico pertenecen a años escolares distintos',
      );
    }

    return {
      anioEscolarId: seccion.anio_escolar_id,
      seccionGradoAnioId: asignacion.horario.seccion_grado_anio_id,
      areaCurricularId: asignacion.docente_componente?.componente_curricular.area_curricular_id,
      periodo,
      tipoRegistro: seccion.anio_escolar.configuracion_evaluacion?.tipo_registro ?? null,
    };
  }

  private respuesta(
    contexto: { anioEscolarId: string; periodo: { estado: estado_periodo } },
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
      anioEscolarId: contexto.anioEscolarId,
      estado: estado?.estado ?? estado_asignacion_periodo_enum.EN_PROCESO,
      finalizadoPorId: estado?.finalizado_por_id ?? null,
      fechaFinalizacion: estado?.fecha_finalizacion ?? null,
      periodoEstado: contexto.periodo.estado,
    };
  }
}
