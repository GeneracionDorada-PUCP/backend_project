import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, tipo_resultado_promocion } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { MatriculaPromocionService } from './matricula-promocion.service.js';
import { ConsolidacionAnualService } from '../../consolidacion-anual/aplicacion/consolidacion-anual.service.js';
import {
  determinarPromocion,
  type AreaAnual,
  type DetallePromocion,
  type NivelPromocion,
  type SituacionPromocion,
} from '../dominio/determinar-promocion.js';

export interface SituacionAcademicaRespuesta {
  matriculaId: string;
  estudiante: { nombre: string; codigo: string; dni: string | null };
  grado: string;
  seccion: string;
  anio: number;
  situacion: SituacionPromocion;
  politica: { nombre: string; version: string; fuente: string | null };
  fechaCalculo: Date;
  detalle: DetallePromocion;
}

/**
 * Servicio de aplicación para calcular y consultar la situación académica y promoción.
 *
 * @author Generación Dorada
 * @since 2026-11-22
 */
@Injectable()
export class PromocionService {
  private readonly logger = new Logger(PromocionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matriculaPromocion: MatriculaPromocionService,
    private readonly consolidacionAnual: ConsolidacionAnualService,
  ) {}

  /**
   * Calcula o actualiza la situación de promoción de un estudiante persistiendo el resultado.
   */
  async calcular(
    matriculaId: string,
    decisionManual?: 'PROMOVIDO' | 'NO_PROMOVIDO' | 'AUTOMATICO',
  ): Promise<SituacionAcademicaRespuesta> {
    const matricula = await this.obtenerMatricula(matriculaId);
    const evaluacion = await this.evaluar(matricula);

    let situacionFinal: SituacionPromocion = evaluacion.situacion;
    let motivosFinal: string[] = [...evaluacion.detalle.motivos];
    let determinadoPorDirector = false;

    // Verificar si ya fue determinado previamente en base de datos
    const previoDetalle = matricula.resultado_promocion?.detalle as Record<string, unknown> | null;
    const previoDeterminado = Boolean(previoDetalle?.determinadoPorDirector);

    const tieneFaltantes = evaluacion.detalle.motivos.some((m) => m.startsWith('Falta'));

    if (decisionManual) {
      // El director está decidiendo explícitamente ahora
      determinadoPorDirector = true;
      if (decisionManual === 'PROMOVIDO') {
        situacionFinal = 'PROMOVIDO';
        motivosFinal = ['El estudiante ha sido promovido por decisión de la dirección.'];
      } else if (decisionManual === 'NO_PROMOVIDO') {
        situacionFinal = 'NO_PROMOVIDO';
        motivosFinal = ['El estudiante no ha sido promovido por decisión de la dirección.'];
      } else if (decisionManual === 'AUTOMATICO') {
        situacionFinal = evaluacion.situacion === 'PROMOVIDO' ? 'PROMOVIDO' : 'NO_PROMOVIDO';
        motivosFinal =
          situacionFinal === 'PROMOVIDO'
            ? ['El estudiante cumple las condiciones de promoción según la evaluación de sus competencias.']
            : ['El estudiante no cumple con las condiciones para ser promovido según sus competencias.'];
      }
    } else if (previoDeterminado && matricula.resultado_promocion) {
      // Mantener la determinación previa del director si no hay faltantes
      determinadoPorDirector = true;
      situacionFinal = matricula.resultado_promocion.resultado as SituacionPromocion;
      motivosFinal = (previoDetalle?.motivos as string[]) ?? motivosFinal;
    } else if (!tieneFaltantes) {
      // No hay faltantes, pero el director aún no ha decidido
      situacionFinal = 'PENDIENTE_VALIDACION';
      motivosFinal = ['Resultados anuales completos. Pendiente de decisión del director.'];
    }

    const detalleGuardar: DetallePromocion = {
      ...evaluacion.detalle,
      motivos: motivosFinal,
      determinadoPorDirector,
      decisionManual,
    };

    const guardado = await this.prisma.resultado_promocion.upsert({
      where: { matricula_id: matriculaId },
      create: {
        matricula_id: matriculaId,
        politica_promocion_id: matricula.anio_escolar.politica_promocion_id,
        resultado: situacionFinal as tipo_resultado_promocion,
        detalle: detalleGuardar as unknown as Prisma.InputJsonValue,
      },
      update: {
        politica_promocion_id: matricula.anio_escolar.politica_promocion_id,
        resultado: situacionFinal as tipo_resultado_promocion,
        detalle: detalleGuardar as unknown as Prisma.InputJsonValue,
        fecha_calculo: new Date(),
      },
    });

    // Cuando el director emite una decisión definitiva, disparar la matrícula del siguiente año.
    if (
      determinadoPorDirector &&
      (situacionFinal === 'PROMOVIDO' || situacionFinal === 'NO_PROMOVIDO')
    ) {
      await this.matriculaPromocion.dispararMatriculaSiguienteAnio(matriculaId);
    }

    return this.respuesta(matricula, situacionFinal, detalleGuardar, guardado.fecha_calculo);
  }

  async decidir(
    matriculaId: string,
    decision?: 'PROMOVIDO' | 'NO_PROMOVIDO' | 'AUTOMATICO',
  ): Promise<SituacionAcademicaRespuesta> {
    return this.calcular(matriculaId, decision ?? 'AUTOMATICO');
  }

  /**
   * Recalcula la situación académica de las matrículas indicadas (por ejemplo tras cierre de curso o registro de notas).
   */
  async recalcularPorMatriculas(matriculaIds: string[]): Promise<void> {
    const unicos = [...new Set(matriculaIds)].filter(Boolean);
    for (const matriculaId of unicos) {
      try {
        await this.calcular(matriculaId);
      } catch (error) {
        this.logger.warn(
          `No se pudo recalcular la promoción de la matrícula ${matriculaId}: ${error}`,
        );
      }
    }
  }

  /**
   * Recalcula la situación académica de todos los estudiantes de una asignación de curso (por ejemplo al finalizar/cerrar curso).
   */
  async recalcularPorAsignacionCurso(asignacionCursoId: string): Promise<void> {
    const asignacion = await this.prisma.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      include: {
        horario: {
          select: { seccion_grado_anio_id: true },
        },
      },
    });

    if (!asignacion?.horario?.seccion_grado_anio_id) {
      return;
    }

    const matriculas = await this.prisma.matricula.findMany({
      where: {
        seccion_grado_anio_id: asignacion.horario.seccion_grado_anio_id,
        estado: 'CONFIRMADA',
      },
      select: { id: true },
    });

    await this.recalcularPorMatriculas(matriculas.map((m) => m.id));
  }

  /**
   * Consulta la situación académica almacenada en BD.
   * Sin ejecución dinámica de evaluar al ingresar al detalle si ya existe resultado.
   */
  async consultar(matriculaId: string): Promise<SituacionAcademicaRespuesta> {
    const matricula = await this.obtenerMatricula(matriculaId);

    if (matricula.resultado_promocion) {
      return this.respuesta(
        matricula,
        matricula.resultado_promocion.resultado as SituacionPromocion,
        matricula.resultado_promocion.detalle as unknown as DetallePromocion,
        matricula.resultado_promocion.fecha_calculo,
      );
    }

    const evaluacion = await this.evaluar(matricula);
    return this.respuesta(matricula, evaluacion.situacion, evaluacion.detalle, new Date());
  }

  async listar(anioEscolarId: string, seccionGradoAnioId?: string, busqueda?: string) {
    const matriculas = await this.prisma.matricula.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        estado: 'CONFIRMADA',
        ...(seccionGradoAnioId ? { seccion_grado_anio_id: seccionGradoAnioId } : {}),
        ...(busqueda
          ? {
              estudiante: {
                OR: [
                  { codigo_estudiante: { contains: busqueda, mode: 'insensitive' } },
                  { persona: { nombres: { contains: busqueda, mode: 'insensitive' } } },
                  { persona: { apellido_paterno: { contains: busqueda, mode: 'insensitive' } } },
                ],
              },
            }
          : {}),
      },
      select: { id: true },
      orderBy: { estudiante: { persona: { apellido_paterno: 'asc' } } },
    });

    // La consulta de nómina es de solo lectura: devuelve el resultado persistido
    return Promise.all(matriculas.map(({ id }) => this.consultar(id)));
  }

  /**
   * Procedimiento interno para evaluar y consolidar las notas actualizadas de la matrícula.
   */
  private async evaluar(matricula: Awaited<ReturnType<PromocionService['obtenerMatricula']>>) {
    const gradoNumero = Number.parseInt(matricula.seccion_grado_anio?.grado.nombre ?? '', 10);
    const esperadas = await this.prisma.componente_grado_competencia.findMany({
      where: {
        grado_id: matricula.seccion_grado_anio?.grado_id,
        competencia: { fecha_eliminacion: null },
        componente_grado: { componente_curricular: { area_curricular_id: { not: null } } },
      },
      select: {
        competencia: {
          select: {
            id: true,
            nombre: true,
            area_curricular: { select: { id: true, nombre: true } },
          },
        },
      },
    });

    const unicas = new Map(esperadas.map((fila) => [fila.competencia.id, fila.competencia]));
    const notas = await this.resolverNotasActualizadas(matricula.id, unicas);

    const ficha = matricula.estudiante.ficha_complementaria;
    const exoneracionesAutorizadas = matricula.exoneracion ?? [];

    const esAreaExonerada = (area: { id: string; nombre: string }) => {
      const norm = area.nombre
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const porFicha =
        (ficha?.exoneracion_educacion_fisica && (norm.includes('fisica') || norm.includes('deporte'))) ||
        (ficha?.exoneracion_religion && norm.includes('religi'));
      const porAutorizacion = exoneracionesAutorizadas.some(
        (e) =>
          e.estado === 'AUTORIZADA' &&
          e.area_curricular_id === area.id &&
          (e.alcance === 'AREA' || !e.competencia_id),
      );
      return Boolean(porFicha || porAutorizacion);
    };

    const esCompetenciaExonerada = (competencia: {
      id: string;
      area_curricular: { id: string; nombre: string };
    }) => {
      if (esAreaExonerada(competencia.area_curricular)) { return true; }
      return exoneracionesAutorizadas.some(
        (e) => e.estado === 'AUTORIZADA' && e.competencia_id === competencia.id,
      );
    };

    const faltantes = [...unicas.values()]
      .filter((competencia) => !esCompetenciaExonerada(competencia) && !notas.has(competencia.id))
      .map((competencia) => `Falta el resultado anual de ${competencia.nombre}.`);
    if (!matricula.seccion_grado_anio) {
      faltantes.push('La matrícula no tiene una sección y grado asignados.');
    }

    const agrupadas = new Map<string, AreaAnual>();
    for (const competencia of unicas.values()) {
      const areaExon = esAreaExonerada(competencia.area_curricular);
      const compExon = areaExon || esCompetenciaExonerada(competencia);
      const nivel = notas.get(competencia.id);
      let nivelFinal: NivelPromocion;
      if (compExon) {
        nivelFinal = 'EXONERADO';
      } else if (nivel && ['AD', 'A', 'B', 'C'].includes(nivel)) {
        nivelFinal = nivel as NivelPromocion;
      } else {
        nivelFinal = 'FALTA';
      }

      const area = agrupadas.get(competencia.area_curricular.id) ?? {
        areaId: competencia.area_curricular.id,
        area: competencia.area_curricular.nombre,
        exonerada: areaExon,
        competencias: [],
      };
      area.competencias.push({
        competenciaId: competencia.id,
        competencia: competencia.nombre,
        nivel: nivelFinal,
      });
      agrupadas.set(area.areaId, area);
    }

    const evaluacion = determinarPromocion(gradoNumero, [...agrupadas.values()], faltantes);
    return { situacion: evaluacion.situacion, detalle: evaluacion.detalle };
  }

  /**
   * Procedimiento propio que recopila y calcula las calificaciones actualizadas de todas las
   * competencias esperadas consultando notas anuales, notas de periodo y evidencias de bimestres.
   */
  private async resolverNotasActualizadas(
    matriculaId: string,
    unicas: Map<string, { id: string; nombre: string }>,
  ): Promise<Map<string, string>> {
    const notas = new Map<string, string>();

    // 1. Notas anuales oficiales ya persistidas
    const notasAnuales = await this.prisma.nota_competencia_anual.findMany({
      where: { matricula_id: matriculaId },
      include: { nivel_logro: true },
    });
    for (const na of notasAnuales) {
      if (na.nivel_logro?.nombre) {
        notas.set(na.competencia_id, na.nivel_logro.nombre);
      }
    }

    const faltantesIds = [...unicas.keys()].filter((id) => !notas.has(id));
    if (faltantesIds.length === 0) {
      return notas;
    }

    // 2. Notas consolidadas por periodo académico
    const notasPeriodo = await this.prisma.nota_competencia_periodo.findMany({
      where: {
        matricula_id: matriculaId,
        competencia_id: { in: faltantesIds },
      },
      include: {
        nivel_logro: true,
        periodo_academico: true,
      },
    });

    // 3. Evidencias calificadas en entregables vigentes
    const evidencias = await this.prisma.evidencia.findMany({
      where: {
        matricula_id: matriculaId,
        entregable: {
          competencia_id: { in: faltantesIds },
          fecha_eliminacion: null,
        },
      },
      include: {
        nivel_logro: true,
        entregable: {
          include: {
            periodo_academico: true,
          },
        },
      },
    });

    // Calcular el nivel para cada competencia no consolidada
    for (const compId of faltantesIds) {
      const notasPorPeriodo = new Map<number, string>();

      // Periodos guardados en nota_competencia_periodo
      const delPeriodo = notasPeriodo.filter((np) => np.competencia_id === compId);
      for (const np of delPeriodo) {
        if (np.nivel_logro?.nombre) {
          notasPorPeriodo.set(np.periodo_academico.orden, np.nivel_logro.nombre);
        }
      }

      // Evidencias para periodos que no tengan nota_competencia_periodo
      const evs = evidencias.filter((e) => e.entregable?.competencia_id === compId);
      for (const e of evs) {
        const orden = e.entregable.periodo_academico.orden;
        if (!notasPorPeriodo.has(orden)) {
          let nivel = e.nivel_logro?.nombre;
          if (!nivel && e.nota_original !== null) {
            const valor = Number(e.nota_original);
            if (valor >= 18) {
              nivel = 'AD';
            } else if (valor >= 14) {
              nivel = 'A';
            } else if (valor >= 11) {
              nivel = 'B';
            } else {
              nivel = 'C';
            }
          }
          if (nivel) {
            notasPorPeriodo.set(orden, nivel);
          }
        }
      }

      if (notasPorPeriodo.size > 0) {
        const nivelesOrdenados = [...notasPorPeriodo.entries()]
          .sort(([a], [b]) => a - b)
          .map(([, nivel]) => nivel);

        const frecuencias = new Map<string, number>();
        for (const n of nivelesOrdenados) {
          frecuencias.set(n, (frecuencias.get(n) ?? 0) + 1);
        }

        let mejorNivel = nivelesOrdenados[nivelesOrdenados.length - 1] ?? 'A';
        let maxFrec = 0;
        for (const [lvl, frec] of frecuencias.entries()) {
          if (frec > maxFrec) {
            maxFrec = frec;
            mejorNivel = lvl;
          }
        }

        notas.set(compId, mejorNivel);
      }
    }

    return notas;
  }

  async anios() {
    return this.prisma.anio_escolar.findMany({
      select: { id: true, anio: true },
      orderBy: { anio: 'desc' },
    });
  }

  async secciones(anioEscolarId: string) {
    return this.prisma.seccion_grado_anio.findMany({
      where: { anio_escolar_id: anioEscolarId },
      select: { id: true, nombre: true, grado: { select: { nombre: true } } },
      orderBy: [{ grado: { nombre: 'asc' } }, { nombre: 'asc' }],
    });
  }

  private async obtenerMatricula(matriculaId: string) {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: {
        estudiante: { include: { persona: true, ficha_complementaria: true } },
        seccion_grado_anio: { include: { grado: true } },
        anio_escolar: { include: { politica_promocion: true } },
        nota_competencia_anual: { include: { nivel_logro: true } },
        resultado_promocion: true,
        exoneracion: {
          where: { estado: 'AUTORIZADA' },
          include: { area_curricular: true },
        },
      },
    });
    if (!matricula) {
      throw new NotFoundException('Matrícula no encontrada');
    }
    return matricula;
  }

  private respuesta(
    matricula: Awaited<ReturnType<PromocionService['obtenerMatricula']>>,
    situacion: SituacionPromocion,
    detalle: DetallePromocion,
    fechaCalculo: Date,
  ): SituacionAcademicaRespuesta {
    const persona = matricula.estudiante.persona;
    return {
      matriculaId: matricula.id,
      estudiante: {
        nombre: [persona.apellido_paterno, persona.apellido_materno, persona.nombres]
          .filter(Boolean)
          .join(' '),
        codigo: matricula.estudiante.codigo_estudiante,
        dni: persona.dni,
      },
      grado: matricula.seccion_grado_anio?.grado.nombre ?? 'Sin grado',
      seccion: matricula.seccion_grado_anio?.nombre ?? 'Sin sección',
      anio: matricula.anio_escolar.anio,
      situacion,
      politica: {
        nombre: matricula.anio_escolar.politica_promocion.nombre,
        version: matricula.anio_escolar.politica_promocion.version,
        fuente: matricula.anio_escolar.politica_promocion.fuente_normativa,
      },
      fechaCalculo,
      detalle,
    };
  }
}
