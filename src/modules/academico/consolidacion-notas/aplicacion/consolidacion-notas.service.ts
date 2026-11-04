import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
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
import {
  asegurarAsignacionPeriodoNoFinalizada,
  bloquearAsignacionPeriodo,
} from '../../finalizacion-asignacion-periodo/aplicacion/bloqueo-asignacion-periodo.js';
import {
  consolidarPromedioNumerico,
  consolidarPromedioCualitativo,
  evidenciaCalificada,
} from '../dominio/consolidacion-notas.js';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import {
  ExoneracionesService,
  claveCobertura,
} from '../../exoneraciones/aplicacion/exoneraciones.service.js';

type Cliente = PrismaService | Prisma.TransactionClient;

interface EvidenciaCalculable {
  id: string;
  matricula_id: string;
  estado: estado_evidencia;
  nota_original: Prisma.Decimal | null;
  nivel_logro_id: string | null;
  nivel_logro: { nombre: string; valor_ordinal: number } | null;
}

interface NodoEntregable {
  id: string;
  titulo: string;
  estado: estado_entregable;
  entregable_padre_id: string | null;
  competencia_id: string | null;
  competencia: { id: string; nombre: string } | null;
  other_entregable: { id: string }[];
  evidencia: EvidenciaCalculable[];
}

export type EstadoConsolidacion =
  'CALIFICADO' | 'PENDIENTE' | 'EXONERADO_SIN_NOTA' | 'NO_VERIFICABLE';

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
  completo: boolean;
  faltantes: string[];
  /** Detalle de lo que falta; vacío en resultados leídos desde la persistencia oficial. */
  hojasPendientes: HojaPendienteConsolidacion[];
  hojasNoVerificables: HojaNoVerificableConsolidacion[];
}

/**
 * CALCULADO: resultado del motor sobre las evidencias actuales (asignación EN_PROCESO).
 * PERSISTIDO: resultado oficial guardado en nota_competencia_periodo (asignación FINALIZADA).
 */
export type OrigenConsolidacion = 'CALCULADO' | 'PERSISTIDO';

export interface ConsolidacionNotasRespuesta {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  anioEscolarId: string;
  anio: number;
  tipoRegistro: tipo_registro;
  periodoEstado: estado_periodo;
  resultados: ResultadoConsolidacion[];
  notasPersistidas: number;
  completo: boolean;
  observaciones: string[];
  origen: OrigenConsolidacion;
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
  ) {}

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
    return this.leerPersistidos(this.prisma, contexto);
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
    if (await this.estaFinalizada(this.prisma, asignacionCursoId, periodoAcademicoId)) {
      return this.leerPersistidos(this.prisma, contexto);
    }
    return this.calcular(this.prisma, contexto);
  }

  /**
   * Contrato oficial de resultados por asignación y periodo para otros módulos (A4, A5).
   * No valida la cuenta: quien llama ya autorizó la operación. Con la asignación FINALIZADA
   * devuelve lo persistido; si está EN_PROCESO, el cálculo actual del motor. Distingue
   * CALIFICADO, PENDIENTE, EXONERADO_SIN_NOTA y NO_VERIFICABLE sin inventar valores.
   *
   * @param cliente cliente Prisma o la transacción de quien llama, para leer bajo sus bloqueos
   */
  async consultarResultadosOficiales(
    cliente: Cliente,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<ConsolidacionNotasRespuesta> {
    const contexto = await this.construirContexto(cliente, asignacionCursoId, periodoAcademicoId);
    if (await this.estaFinalizada(cliente, asignacionCursoId, periodoAcademicoId)) {
      return this.leerPersistidos(cliente, contexto);
    }
    return this.calcular(cliente, contexto);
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
      promedioMostrado: fila.valor_numerico?.toFixed(2) ?? null,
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
        estado: this.estadoPersistido(item.estado),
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
  ): Promise<ConsolidacionNotasRespuesta> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
        await bloquearAsignacionPeriodo(tx, asignacionCursoId, periodoAcademicoId, 'SHARE');
        await asegurarAsignacionPeriodoNoFinalizada(tx, asignacionCursoId, periodoAcademicoId);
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
        const resultado = await this.calcular(tx, contexto);
        const notasPersistidas = await this.persistirResultadosOficiales(tx, resultado);
        return { ...resultado, notasPersistidas };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 15000,
      },
    );
  }

  private async estaFinalizada(
    prisma: Cliente,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<boolean> {
    const estado = await prisma.estado_asignacion_periodo.findUnique({
      where: {
        asignacion_curso_id_periodo_academico_id: {
          asignacion_curso_id: asignacionCursoId,
          periodo_academico_id: periodoAcademicoId,
        },
      },
      select: { estado: true },
    });
    return estado?.estado === estado_asignacion_periodo_enum.FINALIZADO;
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
    const exigibles = await this.competenciasExigibles.consultar(contexto.asignacionCursoId);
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
            completo: false,
            faltantes: ['SIN_CONSOLIDAR'],
            hojasPendientes: [],
            hojasNoVerificables: [],
          });
          continue;
        }
        resultados.push({
          matriculaId: fila.matricula_id,
          estudiante: matricula.estudiante,
          competenciaId: fila.competencia_id,
          competencia: fila.competencia.nombre,
          estado: this.estadoRespuesta(fila.estado),
          entregablesAplicables: 0,
          evidenciasCalificadas: 0,
          evidenciasPendientes: 0,
          exoneraciones: 0,
          promedioExacto:
            fila.valor_numerico?.toString() ?? fila.promedio_ordinal?.toString() ?? null,
          promedioMostrado: fila.valor_numerico?.toFixed(2) ?? null,
          nivelLogro: fila.nivel_logro
            ? {
                id: fila.nivel_logro_id!,
                nombre: fila.nivel_logro.nombre,
                valorOrdinal: fila.nivel_logro.valor_ordinal,
              }
            : null,
          completo:
            fila.estado === estado_resultado_competencia.CALIFICADO ||
            fila.estado === estado_resultado_competencia.EXONERADO_SIN_NOTA,
          faltantes: [],
          hojasPendientes: [],
          hojasNoVerificables: [],
        });
      }
    }
    return {
      asignacionCursoId: contexto.asignacionCursoId,
      periodoAcademicoId: contexto.periodoAcademicoId,
      anioEscolarId: contexto.anioEscolarId,
      anio: contexto.anio,
      tipoRegistro: contexto.tipoRegistro,
      periodoEstado: contexto.periodoEstado,
      resultados,
      notasPersistidas: filas.length,
      completo:
        exigibles.estadoConfiguracion !== 'INCOMPLETA' &&
        resultados.every((resultado) => resultado.completo),
      observaciones: exigibles.observaciones,
      origen: 'PERSISTIDO',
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
      throw new ForbiddenException('El docente no es titular de la asignación de curso');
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
    const [matriculas, nodos] = await Promise.all([
      this.matriculasConfirmadas(prisma, contexto.seccionGradoAnioId),
      prisma.entregable.findMany({
        where: {
          asignacion_curso_id: contexto.asignacionCursoId,
          periodo_academico_id: contexto.periodoAcademicoId,
          fecha_eliminacion: null,
        },
        select: {
          id: true,
          titulo: true,
          estado: true,
          entregable_padre_id: true,
          competencia_id: true,
          competencia: { select: { id: true, nombre: true } },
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
    ]);

    const mapa = new Map(nodos.map((nodo) => [nodo.id, nodo as NodoEntregable]));
    const hojas = nodos.filter((nodo) => nodo.other_entregable.length === 0) as NodoEntregable[];
    // Competencia propia o heredada del ancestro más cercano, e ids de los ancestros: una
    // exoneración ENTREGABLE sobre un padre también cubre sus hojas.
    const linaje = (nodo: NodoEntregable) => {
      let competencia: { id: string; nombre: string } | null = null;
      const ancestroIds: string[] = [];
      const vistos = new Set<string>([nodo.id]);
      let actual: NodoEntregable | undefined = nodo;
      while (actual) {
        if (!competencia && actual.competencia_id && actual.competencia) {
          competencia = actual.competencia;
        }
        const padreId: string | null = actual.entregable_padre_id;
        if (!padreId || vistos.has(padreId)) {
          break;
        }
        vistos.add(padreId);
        ancestroIds.push(padreId);
        actual = mapa.get(padreId);
      }
      return { competencia, ancestroIds };
    };

    const obligatorias = new Set(exigibles.competencias.map((competencia) => competencia.id));
    const hojasEvaluables = hojas
      .filter((hoja) => hoja.estado !== estado_entregable.BORRADOR)
      .flatMap((hoja) => {
        const { competencia, ancestroIds } = linaje(hoja);
        return competencia && obligatorias.has(competencia.id)
          ? [{ hoja, competenciaId: competencia.id, ancestroIds }]
          : [];
      });
    const coberturas = await this.exoneraciones.verificarCoberturasPorLote(prisma, {
      areaCurricularId: contexto.areaCurricularId,
      fechaInicio: contexto.periodoFechaInicio,
      fechaFin: contexto.periodoFechaFin,
      matriculaIds: matriculas.map((matricula) => matricula.id),
      hojas: hojasEvaluables.map((item) => ({
        id: item.hoja.id,
        competenciaId: item.competenciaId,
        ancestroIds: item.ancestroIds,
      })),
    });

    const resultados: ResultadoConsolidacion[] = [];
    for (const matricula of matriculas) {
      for (const competencia of exigibles.competencias) {
        const entregables = hojasEvaluables
          .filter((item) => item.competenciaId === competencia.id)
          .map(({ hoja }) => ({
            hoja,
            evidencias: hoja.evidencia.filter((item) => item.matricula_id === matricula.id),
            cobertura: coberturas.get(claveCobertura(matricula.id, hoja.id)) ?? {
              resultado: 'NO_APLICA' as const,
              motivo: 'No existe una autorización vigente aplicable',
            },
          }));
        const noVerificables = entregables.filter(
          (item) => item.cobertura.resultado === 'NO_VERIFICABLE',
        );
        const aplicables = entregables.filter((item) => item.cobertura.resultado !== 'APLICA');
        const exigidas = aplicables.filter((item) => item.cobertura.resultado === 'NO_APLICA');
        const calificadas = exigidas
          .flatMap((item) => item.evidencias)
          .filter((item) => evidenciaCalificada(item, contexto.tipoRegistro));
        const hojasPendientes = exigidas
          .filter(
            (item) =>
              !item.evidencias.some((evidencia) =>
                evidenciaCalificada(evidencia, contexto.tipoRegistro),
              ),
          )
          .map(({ hoja }) => ({ id: hoja.id, titulo: hoja.titulo, estado: hoja.estado }));
        const faltantes = entregables.length === 0 ? ['SIN_HOJAS_EVALUABLES'] : [];
        const estado: EstadoConsolidacion = noVerificables.length
          ? 'NO_VERIFICABLE'
          : aplicables.length === 0 && entregables.length > 0
            ? 'EXONERADO_SIN_NOTA'
            : hojasPendientes.length > 0 || !entregables.length
              ? 'PENDIENTE'
              : 'CALIFICADO';
        const calculo =
          contexto.tipoRegistro === tipo_registro.CUANTITATIVO && estado === 'CALIFICADO'
            ? consolidarPromedioNumerico(
                calificadas.map((item) => item.nota_original!),
                contexto.equivalencias,
              )
            : null;
        const cualitativo =
          contexto.tipoRegistro === tipo_registro.CUALITATIVO && estado === 'CALIFICADO'
            ? consolidarPromedioCualitativo(
                calificadas
                  .filter((item) => item.nivel_logro)
                  .map((item) => ({ id: item.nivel_logro_id!, nombre: item.nivel_logro!.nombre })),
              )
            : null;
        resultados.push({
          matriculaId: matricula.id,
          estudiante: matricula.estudiante,
          competenciaId: competencia.id,
          competencia: competencia.nombre,
          estado,
          entregablesAplicables: aplicables.length,
          evidenciasCalificadas: calificadas.length,
          evidenciasPendientes: hojasPendientes.length,
          exoneraciones: entregables.length - aplicables.length,
          promedioExacto:
            calculo?.promedioExacto.toString() ?? cualitativo?.promedioExacto.toString() ?? null,
          promedioMostrado: calculo?.promedioMostrado ?? null,
          nivelLogro: calculo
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
              : null,
          completo: estado === 'CALIFICADO' || estado === 'EXONERADO_SIN_NOTA',
          faltantes,
          hojasPendientes,
          hojasNoVerificables: noVerificables.map(({ hoja, cobertura }) => ({
            id: hoja.id,
            titulo: hoja.titulo,
            motivo: cobertura.motivo,
          })),
        });
      }
    }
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
        exigibles.estadoConfiguracion !== 'INCOMPLETA' &&
        resultados.every((resultado) => resultado.completo),
      observaciones: [
        ...exigibles.observaciones,
        ...(exigibles.estadoConfiguracion === 'NO_EVALUABLE'
          ? []
          : resultados.some((resultado) => resultado.faltantes.length)
            ? ['Hay competencias exigibles sin hojas evaluables']
            : []),
      ],
      origen: 'CALCULADO',
    };
  }

  private estadoPersistido(estado: EstadoConsolidacion): estado_resultado_competencia {
    return estado_resultado_competencia[estado];
  }

  private estadoRespuesta(estado: estado_resultado_competencia): EstadoConsolidacion {
    return estado as EstadoConsolidacion;
  }
}
