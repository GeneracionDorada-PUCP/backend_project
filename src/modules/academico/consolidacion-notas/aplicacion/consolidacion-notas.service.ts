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
  estado_evidencia,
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
} from '../dominio/consolidacion-notas.js';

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
  entregable_padre_id: string | null;
  competencia_id: string | null;
  competencia: { id: string; nombre: string } | null;
  other_entregable: { id: string }[];
  evidencia: EvidenciaCalculable[];
}

export type EstadoConsolidacion = 'COMPLETA' | 'INCOMPLETA' | 'SIN_NOTAS' | 'EXONERADA';

export interface ResultadoConsolidacion {
  matriculaId: string;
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
}

export interface ConsolidacionNotasRespuesta {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  anioEscolarId: string;
  anio: number;
  tipoRegistro: tipo_registro;
  periodoEstado: estado_periodo;
  resultados: ResultadoConsolidacion[];
  notasPersistidas: number;
}

@Injectable()
export class ConsolidacionNotasService {
  constructor(private readonly prisma: PrismaService) {}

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
    const matriculas = await this.prisma.matricula.findMany({
      where: {
        seccion_grado_anio_id: contexto.seccionGradoAnioId,
        estado: 'CONFIRMADA',
      },
      select: { id: true },
    });
    const filas = await this.prisma.nota_competencia_periodo.findMany({
      where: {
        periodo_academico_id: periodoAcademicoId,
        matricula_id: { in: matriculas.map((matricula) => matricula.id) },
      },
      include: { competencia: true, nivel_logro: true },
    });
    return {
      asignacionCursoId,
      periodoAcademicoId,
      anioEscolarId: contexto.anioEscolarId,
      anio: contexto.anio,
      tipoRegistro: contexto.tipoRegistro,
      periodoEstado: contexto.periodoEstado,
      resultados: filas.map((fila) => ({
        matriculaId: fila.matricula_id,
        competenciaId: fila.competencia_id,
        competencia: fila.competencia.nombre,
        estado: 'COMPLETA' as const,
        entregablesAplicables: 0,
        evidenciasCalificadas: 0,
        evidenciasPendientes: 0,
        exoneraciones: 0,
        promedioExacto: null,
        promedioMostrado: null,
        nivelLogro: {
          id: fila.nivel_logro_id,
          nombre: fila.nivel_logro.nombre,
          valorOrdinal: fila.nivel_logro.valor_ordinal,
        },
      })),
      notasPersistidas: filas.length,
    };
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
    const estadoAsignacion = await this.prisma.estado_asignacion_periodo.findUnique({
      where: {
        asignacion_curso_id_periodo_academico_id: {
          asignacion_curso_id: asignacionCursoId,
          periodo_academico_id: periodoAcademicoId,
        },
      },
      select: { estado: true },
    });
    if (estadoAsignacion?.estado === estado_asignacion_periodo_enum.FINALIZADO) {
      return this.consultar(asignacionCursoId, periodoAcademicoId, cuentaUsuarioId);
    }
    return this.calcular(this.prisma, contexto);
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
        if (contexto.tipoRegistro !== tipo_registro.CUANTITATIVO) {
          throw new ConflictException(
            'La consolidación automática de régimen cualitativo requiere una regla institucional de agregación',
          );
        }

        for (const item of resultado.resultados) {
          if (item.estado !== 'COMPLETA' || !item.nivelLogro || !item.promedioExacto) {
            continue;
          }
          await tx.nota_competencia_periodo.upsert({
            where: {
              matricula_id_competencia_id_periodo_academico_id: {
                matricula_id: item.matriculaId,
                competencia_id: item.competenciaId,
                periodo_academico_id: periodoAcademicoId,
              },
            },
            create: {
              matricula_id: item.matriculaId,
              competencia_id: item.competenciaId,
              periodo_academico_id: periodoAcademicoId,
              nivel_logro_id: item.nivelLogro.id,
              promedio_ordinal: item.nivelLogro.valorOrdinal,
            },
            update: {
              nivel_logro_id: item.nivelLogro.id,
              promedio_ordinal: item.nivelLogro.valorOrdinal,
              fecha_modificacion: new Date(),
            },
          });
        }
        return {
          ...resultado,
          notasPersistidas: resultado.resultados.filter(
            (item) => item.estado === 'COMPLETA' && item.nivelLogro,
          ).length,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 15000,
      },
    );
  }

  private async validarContexto(
    prisma: Cliente,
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

    const [asignacion, periodo] = await Promise.all([
      prisma.asignacion_curso.findUnique({
        where: { id: asignacionCursoId },
        select: {
          docente_id: true,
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
        select: { estado: true, anio_escolar_id: true },
      }),
    ]);
    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    if (asignacion.docente_id !== docente.id) {
      throw new ForbiddenException('El docente no es titular de la asignación de curso');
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
      seccionGradoAnioId: asignacion.horario.seccion_grado_anio.id,
      anio: anio.anio,
      periodoEstado: periodo.estado,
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

  private async calcular(prisma: Cliente, contexto: Awaited<ReturnType<ConsolidacionNotasService['validarContexto']>>) {
    const asignacion = await prisma.asignacion_curso.findUnique({
      where: { id: contexto.asignacionCursoId },
      select: {
        horario: { select: { seccion_grado_anio_id: true } },
      },
    });
    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }

    const [matriculas, nodos] = await Promise.all([
      prisma.matricula.findMany({
        where: { seccion_grado_anio_id: asignacion.horario.seccion_grado_anio_id, estado: 'CONFIRMADA' },
        select: { id: true },
      }),
      prisma.entregable.findMany({
        where: {
          asignacion_curso_id: contexto.asignacionCursoId,
          periodo_academico_id: contexto.periodoAcademicoId,
          fecha_eliminacion: null,
        },
        select: {
          id: true,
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
      }),
    ]);

    const mapa = new Map(nodos.map((nodo) => [nodo.id, nodo as NodoEntregable]));
    const hojas = nodos.filter((nodo) => nodo.other_entregable.length === 0) as NodoEntregable[];
    const competenciaDe = (nodo: NodoEntregable) => {
      let actual: NodoEntregable | undefined = nodo;
      const vistos = new Set<string>();
      while (actual && !vistos.has(actual.id)) {
        if (actual.competencia_id && actual.competencia) {
          return actual.competencia;
        }
        vistos.add(actual.id);
        actual = actual.entregable_padre_id ? mapa.get(actual.entregable_padre_id) : undefined;
      }
      return null;
    };

    const porClave = new Map<string, {
      matriculaId: string;
      competenciaId: string;
      competencia: string;
      entregables: EvidenciaCalculable[][];
      exoneraciones: number;
    }>();
    for (const hoja of hojas) {
      const competencia = competenciaDe(hoja);
      if (!competencia) {
        continue;
      }
      for (const matricula of matriculas) {
        const clave = `${matricula.id}:${competencia.id}`;
        const grupo = porClave.get(clave) ?? {
          matriculaId: matricula.id,
          competenciaId: competencia.id,
          competencia: competencia.nombre,
          entregables: [],
          exoneraciones: 0,
        };
        const evidencia = hoja.evidencia.filter((item) => item.matricula_id === matricula.id);
        grupo.entregables.push(evidencia);
        if (evidencia.some((item) => item.estado === estado_evidencia.EXONERADO)) {
          grupo.exoneraciones += 1;
        }
        porClave.set(clave, grupo);
      }
    }

    const resultados: ResultadoConsolidacion[] = [];
    for (const grupo of porClave.values()) {
      const aplicables = grupo.entregables.filter(
        (evidencias) => !evidencias.some((item) => item.estado === estado_evidencia.EXONERADO),
      );
      const calificadas = aplicables.flat().filter(
        (item) => item.estado === estado_evidencia.CALIFICADA && item.nota_original !== null,
      );
      const pendientes = aplicables.filter(
        (evidencias) => !evidencias.some((item) => item.estado === estado_evidencia.CALIFICADA),
      ).length;
      const estado: EstadoConsolidacion = aplicables.length === 0
        ? 'EXONERADA'
        : calificadas.length === 0
          ? 'SIN_NOTAS'
          : pendientes > 0
            ? 'INCOMPLETA'
            : 'COMPLETA';
      const calculo = contexto.tipoRegistro === tipo_registro.CUANTITATIVO
        ? consolidarPromedioNumerico(
            calificadas.map((item) => item.nota_original!),
            contexto.equivalencias,
          )
        : null;
      resultados.push({
        matriculaId: grupo.matriculaId,
        competenciaId: grupo.competenciaId,
        competencia: grupo.competencia,
        estado,
        entregablesAplicables: aplicables.length,
        evidenciasCalificadas: calificadas.length,
        evidenciasPendientes: pendientes,
        exoneraciones: grupo.exoneraciones,
        promedioExacto: calculo?.promedioExacto.toString() ?? null,
        promedioMostrado: calculo?.promedioMostrado ?? null,
        nivelLogro: calculo
          ? {
              id: calculo.equivalencia.nivelLogroId,
              nombre: calculo.equivalencia.nombre,
              valorOrdinal: calculo.equivalencia.valorOrdinal,
            }
          : null,
      });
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
    };
  }
}
