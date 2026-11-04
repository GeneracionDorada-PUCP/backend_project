import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma, estado_entregable } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import type {
  CoberturaEntregablesRespuesta,
  CompetenciaExigibleItem,
  EstadoConfiguracionCompetencias,
  HojaEvaluableItem,
  ParametrosConsultaCobertura,
} from '../dominio/cobertura-entregables.types.js';

interface NodoConsultaEntregable {
  id: string;
  titulo: string;
  estado: estado_entregable;
  peso_componente: Prisma.Decimal | number;
  fecha_limite: Date | null;
  entregable_padre_id: string | null;
  competencia_id: string | null;
  competencia: {
    id: string;
    nombre: string;
  } | null;
}

type ClientePrisma = PrismaService | Prisma.TransactionClient;

/**
 * @fileoverview Servicio de aplicación para consultar la cobertura de entregables por competencias.
 * @author Claudia Fernanda Chauca Polanco (A2) / Generación Dorada
 * @date 01/11/2026
 * @description Implementa el contrato reutilizable que evalúa, por asignación y bimestre, qué
 * competencias exigibles cuentan con hojas evaluables vigentes y cuáles faltan, resolviendo la
 * herencia jerárquica de competencias, componentes NO_EVALUABLE y fechas verificables de evaluación.
 */
@Injectable()
export class CoberturaEntregablesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly competenciasExigiblesService?: CompetenciasExigiblesService,
  ) {}

  /**
   * Consulta la cobertura integral de hojas evaluables por cada competencia exigible.
   *
   * @param parametros Asignación, periodo académico y opcionalmente competencias exigibles previas.
   * @param cliente Transacción o cliente Prisma para participar en operaciones atómicas.
   * @returns Reporte detallado de cobertura con competencias cubiertas, faltantes y hojas asociadas.
   */
  async consultarCobertura(
    parametros: ParametrosConsultaCobertura,
    cliente?: Prisma.TransactionClient,
  ): Promise<CoberturaEntregablesRespuesta> {
    const tx = cliente ?? this.prisma;
    const { asignacionCursoId, periodoAcademicoId } = parametros;

    // 1. Validar la existencia de la asignación y obtener contexto curricular
    const asignacion = await tx.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      select: {
        id: true,
        horario: {
          select: {
            seccion_grado_anio: {
              select: {
                anio_escolar_id: true,
                grado_id: true,
              },
            },
          },
        },
        docente_componente: {
          select: {
            componente_curricular: {
              select: {
                id: true,
                nombre: true,
                area_curricular_id: true,
              },
            },
          },
        },
      },
    });

    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }

    // 2. Validar periodo académico y consistencia con el año escolar
    const periodo = await tx.periodo_academico.findUnique({
      where: { id: periodoAcademicoId },
      select: {
        id: true,
        orden: true,
        anio_escolar_id: true,
        fecha_inicio: true,
        fecha_fin: true,
      },
    });

    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }

    const anioAsignacion = asignacion.horario.seccion_grado_anio.anio_escolar_id;
    if (periodo.anio_escolar_id !== anioAsignacion) {
      throw new BadRequestException(
        'El periodo académico no pertenece al año escolar de la asignación seleccionada',
      );
    }

    // 3. Determinar competencias exigibles y estado curricular (PV-04 / A1)
    let estadoConfiguracion: EstadoConfiguracionCompetencias = 'CONFIGURADA';
    let esEvaluable = true;
    let exigibles: CompetenciaExigibleItem[] = [];
    const observaciones: string[] = [];

    if (parametros.competenciasExigibles !== undefined) {
      exigibles = parametros.competenciasExigibles;
    } else if (this.competenciasExigiblesService) {
      const consultaExigibles =
        await this.competenciasExigiblesService.consultar(asignacionCursoId);
      estadoConfiguracion = consultaExigibles.estadoConfiguracion;
      esEvaluable = consultaExigibles.esEvaluable;
      observaciones.push(...consultaExigibles.observaciones);
      exigibles = consultaExigibles.competencias.map((comp) => ({
        id: comp.id,
        nombre: comp.nombre,
      }));
    } else {
      // Fallback si el servicio no está inyectado: verificar directamente el componente
      const comp = asignacion.docente_componente.componente_curricular;
      if (!comp.area_curricular_id) {
        estadoConfiguracion = 'NO_EVALUABLE';
        esEvaluable = false;
        observaciones.push('El componente curricular no tiene área curricular asociada');
      }
    }

    // 4. Si el componente es NO_EVALUABLE, no se exigen hojas ni competencias
    if (estadoConfiguracion === 'NO_EVALUABLE' || !esEvaluable) {
      const hojasInformativas = await this.obtenerHojasInternas(
        tx,
        asignacionCursoId,
        periodoAcademicoId,
      );
      return {
        asignacionCursoId,
        periodoAcademicoId,
        esEvaluable: false,
        estadoConfiguracion: 'NO_EVALUABLE',
        todasLasCompetenciasCubiertas: true,
        competenciasExigibles: [],
        competenciasCubiertas: [],
        competenciasFaltantes: [],
        hojas: hojasInformativas,
        totalExigibles: 0,
        totalCubiertas: 0,
        totalFaltantes: 0,
        totalHojas: hojasInformativas.length,
        observaciones:
          observaciones.length > 0
            ? observaciones
            : ['El componente curricular está catalogado como no evaluable'],
      };
    }

    // 5. Consultar nodos de entregable y determinar hojas evaluables con herencia
    const todasLasHojas = await this.obtenerHojasInternas(
      tx,
      asignacionCursoId,
      periodoAcademicoId,
    );

    // 6. Cruzar hojas evaluables con el conjunto de competencias exigibles
    const mapaExigibles = new Map(exigibles.map((c) => [c.id, c]));
    const cubiertasSet = new Set<string>();

    const hojasValidas: HojaEvaluableItem[] = [];
    for (const hoja of todasLasHojas) {
      const exigible = mapaExigibles.get(hoja.competenciaId);
      if (exigible) {
        cubiertasSet.add(exigible.id);
        // Garantizar el nombre oficial si la hoja heredó solo el id
        hojasValidas.push({
          ...hoja,
          competencia: exigible.nombre,
        });
      }
    }

    const competenciasCubiertas: CompetenciaExigibleItem[] = [];
    const competenciasFaltantes: CompetenciaExigibleItem[] = [];

    for (const comp of exigibles) {
      if (cubiertasSet.has(comp.id)) {
        competenciasCubiertas.push(comp);
      } else {
        competenciasFaltantes.push(comp);
      }
    }

    const todasLasCompetenciasCubiertas =
      estadoConfiguracion === 'CONFIGURADA' && competenciasFaltantes.length === 0;

    return {
      asignacionCursoId,
      periodoAcademicoId,
      esEvaluable,
      estadoConfiguracion,
      todasLasCompetenciasCubiertas,
      competenciasExigibles: exigibles,
      competenciasCubiertas,
      competenciasFaltantes,
      hojas: hojasValidas,
      totalExigibles: exigibles.length,
      totalCubiertas: competenciasCubiertas.length,
      totalFaltantes: competenciasFaltantes.length,
      totalHojas: hojasValidas.length,
      observaciones,
    };
  }

  /**
   * Obtiene exclusivamente la lista de hojas evaluables vigentes de la asignación y periodo.
   *
   * @param asignacionCursoId Identificador de la asignación.
   * @param periodoAcademicoId Identificador del bimestre o periodo académico.
   * @param cliente Transacción opcional de Prisma.
   * @returns Lista de hojas evaluables con competencia y fecha verificable resueltas.
   */
  async obtenerHojasEvaluables(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cliente?: Prisma.TransactionClient,
  ): Promise<HojaEvaluableItem[]> {
    const tx = cliente ?? this.prisma;
    return this.obtenerHojasInternas(tx, asignacionCursoId, periodoAcademicoId);
  }

  /**
   * Construye el árbol de entregables del bimestre y extrae las hojas terminales con su
   * competencia y fecha límite resueltas mediante herencia hacia arriba.
   */
  private async obtenerHojasInternas(
    tx: ClientePrisma,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<HojaEvaluableItem[]> {
    const nodos: NodoConsultaEntregable[] = await tx.entregable.findMany({
      where: {
        asignacion_curso_id: asignacionCursoId,
        periodo_academico_id: periodoAcademicoId,
        fecha_eliminacion: null,
      },
      select: {
        id: true,
        titulo: true,
        estado: true,
        peso_componente: true,
        fecha_limite: true,
        entregable_padre_id: true,
        competencia_id: true,
        competencia: {
          select: {
            id: true,
            nombre: true,
          },
        },
      },
      orderBy: { fecha_creacion: 'asc' },
    });

    if (nodos.length === 0) {
      return [];
    }

    const mapaNodos = new Map<string, NodoConsultaEntregable>(
      nodos.map((nodo) => [nodo.id, nodo]),
    );

    // Un entregable tiene hijos si aparece como entregable_padre_id de otro nodo vigente
    const padresConHijos = new Set<string>(
      nodos
        .map((nodo) => nodo.entregable_padre_id)
        .filter((id): id is string => id !== null),
    );

    const hojas: HojaEvaluableItem[] = [];

    for (const nodo of nodos) {
      // Si el nodo tiene hijos en este mismo periodo, no es una hoja evaluable
      if (padresConHijos.has(nodo.id)) {
        continue;
      }

      // Solo contar entregables que están publicados (no en borrador ni creados sin publicar)
      if (nodo.estado === 'BORRADOR') {
        continue;
      }

      // Resolver competencia (propia o heredada del padre más cercano)
      const { competenciaId, competenciaNombre } = this.resolverCompetencia(nodo, mapaNodos);

      // Resolver fecha verificable de evaluación (propia o heredada del padre)
      const fechaEvaluacion = this.resolverFechaEvaluacion(nodo, mapaNodos);

      hojas.push({
        id: nodo.id,
        titulo: nodo.titulo,
        estado: nodo.estado,
        competenciaId: competenciaId ?? '',
        competencia: competenciaNombre ?? '',
        entregablePadreId: nodo.entregable_padre_id,
        pesoComponente: Number(nodo.peso_componente),
        fechaEvaluacion,
        tieneFechaVerificable: fechaEvaluacion !== null,
      });
    }

    return hojas;
  }

  /**
   * Recorre la jerarquía ascendente hasta encontrar la primera competencia asociada.
   * Emplea un conjunto de visitados para evitar ciclos en caso de referencias anómalas.
   */
  private resolverCompetencia(
    nodo: NodoConsultaEntregable,
    mapa: Map<string, NodoConsultaEntregable>,
  ): { competenciaId: string | null; competenciaNombre: string | null } {
    const visitados = new Set<string>();
    let actual: NodoConsultaEntregable | undefined = nodo;

    while (actual && !visitados.has(actual.id)) {
      if (actual.competencia_id) {
        return {
          competenciaId: actual.competencia_id,
          competenciaNombre: actual.competencia?.nombre ?? null,
        };
      }
      visitados.add(actual.id);
      actual = actual.entregable_padre_id ? mapa.get(actual.entregable_padre_id) : undefined;
    }

    return { competenciaId: null, competenciaNombre: null };
  }

  /**
   * Recorre la jerarquía ascendente hasta hallar la fecha límite más próxima.
   * Proporciona la fecha verificable de evaluación requerida para resolver exoneraciones temporales.
   */
  private resolverFechaEvaluacion(
    nodo: NodoConsultaEntregable,
    mapa: Map<string, NodoConsultaEntregable>,
  ): Date | null {
    const visitados = new Set<string>();
    let actual: NodoConsultaEntregable | undefined = nodo;

    while (actual && !visitados.has(actual.id)) {
      if (actual.fecha_limite) {
        return actual.fecha_limite;
      }
      visitados.add(actual.id);
      actual = actual.entregable_padre_id ? mapa.get(actual.entregable_padre_id) : undefined;
    }

    return null;
  }
}
