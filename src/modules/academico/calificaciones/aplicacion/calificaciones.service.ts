import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { estado_entregable, estado_evidencia, estado_periodo, tipo_registro } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { GuardarCalificacionesDto } from '../api/dto/guardar-calificaciones.dto.js';
import {
  asegurarAsignacionPeriodoNoFinalizada,
  bloquearAsignacionPeriodo,
} from '../../finalizacion-asignacion-periodo/aplicacion/bloqueo-asignacion-periodo.js';
import { normalizarNotaCuantitativa } from '../../consolidacion-notas/dominio/consolidacion-notas.js';
import {
  SELECCION_COMPETENCIAS_ADICIONALES,
  competenciasDe,
} from '../../entregables/dominio/competencias-entregable.js';
import { resolverLinaje } from '../../entregables/dominio/linaje-entregable.js';
import {
  ExoneracionesService,
  claveCobertura,
} from '../../exoneraciones/aplicacion/exoneraciones.service.js';
import { PromocionService } from '../../promocion/aplicacion/promocion.service.js';
import type { ResultadoCoberturaExoneracion } from '../../exoneraciones/dominio/exoneracion.types.js';

interface CacheEntry<T> {
  data: T;
  expiraEn: number;
}

export interface CalificacionEntregableResumen {
  id: string;
  titulo: string;
  descripcion: string | null;
  fechaLimite: Date | null;
  peso: number;
  asignacionCursoId: string;
  componente: string;
  seccionId: string;
  seccion: string;
  anioEscolarId: string;
  anio: number;
  total: number;
  registrados: number;
}

export interface EstudianteCalificacionDetalle {
  matriculaId: string;
  codigo: string;
  nombre: string;
  nota: number | null;
  nivel: string | null;
  estado: estado_evidencia;
  /** Cobertura de PV-05 para esta hoja; NO_VERIFICABLE no cuenta como exoneración válida. */
  coberturaExoneracion: ResultadoCoberturaExoneracion;
  motivoExoneracion: string | null;
}

export interface ConfiguracionEvaluacionDetalle {
  tipoRegistro: tipo_registro;
  minimo: number | null;
  maximo: number | null;
  niveles: string[];
}

export interface DetalleCalificacionesRespuesta {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  entregable: {
    id: string;
    titulo: string;
    fechaLimite: Date | null;
    peso: number;
    /** Competencias asociadas directamente al entregable; la herencia solo se usa en el calculo. */
    competencia: string | null;
    /** Título del entregable padre que contiene a la hoja, si existe. */
    unidad: string | null;
    estado: estado_entregable;
  };
  curso: string;
  seccion: string;
  anio: number;
  configuracion: ConfiguracionEvaluacionDetalle | null;
  estudiantes: EstudianteCalificacionDetalle[];
}

export interface GuardarCalificacionesRespuesta {
  mensaje: string;
  guardados: number;
}

/**
 * @fileoverview Servicio de aplicación para la gestión y registro de calificaciones de entregables.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 02/10/2026
 * @description Modela la consulta de entregables hoja, consolidación de nóminas y persistencia de notas.
 */
@Injectable()
export class CalificacionesService {
  private readonly detalleCache = new Map<string, CacheEntry<DetalleCalificacionesRespuesta>>();
  private readonly CACHE_TTL_MS = 60_000; // 60 segundos de caché en memoria

  constructor(
    private readonly prisma: PrismaService,
    private readonly exoneraciones: ExoneracionesService,
    @Optional()
    private readonly promocionService?: PromocionService,
  ) {}

  /**
   * Invalida la memoria caché del detalle de calificaciones
   * @param entregableId Identificador UUID opcional del entregable a invalidar
   */
  invalidarCache(entregableId?: string): void {
    if (entregableId) {
      for (const clave of this.detalleCache.keys()) {
        if (clave.endsWith(`:${entregableId}`)) {
          this.detalleCache.delete(clave);
        }
      }
    } else {
      this.detalleCache.clear();
    }
  }

  private async docenteId(cuentaUsuarioId: string): Promise<string> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      select: { persona_id: true },
    });
    if (!cuenta) {
      throw new ForbiddenException('La cuenta docente no está vinculada a una persona');
    }
    const docente = await this.prisma.docente.findFirst({
      where: { persona_id: cuenta.persona_id, activo: true },
      select: { id: true },
    });
    if (!docente) {
      throw new ForbiddenException('No existe un perfil docente activo para esta cuenta');
    }
    return docente.id;
  }

  /**
   * Lista los entregables hoja asignados al docente con avance de calificaciones
   * @param cuentaId Identificador UUID de la cuenta de usuario docente
   * @returns Lista de entregables y métricas de avance de registro
   */
  async listar(cuentaId: string): Promise<CalificacionEntregableResumen[]> {
    const docenteId = await this.docenteId(cuentaId);
    const cursos = await this.prisma.asignacion_curso.findMany({
      where: { docente_id: docenteId },
      include: {
        docente_componente: { include: { componente_curricular: true } },
        horario: {
          include: { seccion_grado_anio: { include: { grado: true, anio_escolar: true } } },
        },
        entregable: {
          where: { fecha_eliminacion: null, estado: { not: 'BORRADOR' } },
          include: {
            other_entregable: { where: { fecha_eliminacion: null } },
            evidencia: true,
            entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
          },
        },
      },
    });
    return Promise.all(
      cursos.flatMap((curso) => {
        const areaId = curso.docente_componente.componente_curricular.area_curricular_id;
        return curso.entregable
          .filter((item) => item.other_entregable.length === 0)
          .map(async (item) => {
            const competencias = competenciasDe(item);
            const matriculas = await this.prisma.matricula.findMany({
              where: {
                seccion_grado_anio_id: curso.horario.seccion_grado_anio.id,
                estado: 'CONFIRMADA',
              },
              select: {
                id: true,
                exoneracion: {
                  where: { estado: 'AUTORIZADA' },
                  select: { area_curricular_id: true, entregable_id: true, competencia_id: true },
                },
              },
            });
            const evaluables = matriculas.filter(
              (m) =>
                !m.exoneracion?.some(
                  (exo) =>
                    (areaId && exo.area_curricular_id === areaId) || exo.entregable_id === item.id,
                ) &&
                // Con varias competencias, la nota solo deja de exigirse si todas están exoneradas
                !(
                  competencias.length > 0 &&
                  competencias.every(({ id }) =>
                    m.exoneracion?.some((exo) => exo.competencia_id === id),
                  )
                ),
            );
            return {
              id: item.id,
              titulo: item.titulo,
              descripcion: item.descripcion,
              fechaLimite: item.fecha_limite,
              peso: Number(item.peso_componente),
              asignacionCursoId: curso.id,
              componente: curso.docente_componente.componente_curricular.nombre,
              seccionId: curso.horario.seccion_grado_anio.id,
              seccion:
                `${curso.horario.seccion_grado_anio.grado.nombre} ` +
                `${curso.horario.seccion_grado_anio.nombre}`,
              anioEscolarId: curso.horario.seccion_grado_anio.anio_escolar_id,
              anio: curso.horario.seccion_grado_anio.anio_escolar.anio,
              total: evaluables.length,
              registrados: item.evidencia.filter((e) => e.estado === estado_evidencia.CALIFICADA)
                .length,
            };
          });
      }),
    );
  }

  /**
   * Obtiene la nómina y resultados de un entregable con soporte de caché
   * @param entregableId Identificador UUID del entregable hoja
   * @param cuentaId Identificador UUID de la cuenta de usuario docente
   * @returns Detalle pedagógico, configuración de evaluación y nómina de estudiantes
   */
  async obtener(entregableId: string, cuentaId: string): Promise<DetalleCalificacionesRespuesta> {
    const clave = `${cuentaId}:${entregableId}`;
    const enCache = this.detalleCache.get(clave);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    const resultado = await this.obtenerDetalle(entregableId, cuentaId, 'consulta');
    this.detalleCache.set(clave, {
      data: resultado,
      expiraEn: Date.now() + this.CACHE_TTL_MS,
    });

    return resultado;
  }

  private async obtenerDetalle(
    entregableId: string,
    cuentaId: string,
    operacion: 'consulta' | 'registro',
  ): Promise<DetalleCalificacionesRespuesta> {
    const docenteId = await this.docenteId(cuentaId);
    const entregable = await this.prisma.entregable.findFirst({
      where: { id: entregableId, fecha_eliminacion: null },
      include: {
        asignacion_curso: {
          include: {
            docente_componente: { include: { componente_curricular: true } },
            horario: {
              include: {
                seccion_grado_anio: {
                  include: {
                    grado: true,
                    anio_escolar: {
                      include: {
                        configuracion_evaluacion: {
                          include: {
                            equivalencia_nivel_logro: { include: { nivel_logro: true } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        competencia: true,
        entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
        periodo_academico: true,
        other_entregable: { where: { fecha_eliminacion: null } },
      },
    });
    if (!entregable) {
      throw new NotFoundException('Entregable no encontrado');
    }
    if (entregable.asignacion_curso.docente_id !== docenteId) {
      throw new ForbiddenException('No tiene permiso para calificar este entregable');
    }
    // AC09 conserva sus consultas de borradores; esta regla solo aplica a Registro de notas.
    if (entregable.estado === estado_entregable.BORRADOR) {
      throw new BadRequestException(
        'El entregable está en estado BORRADOR y no está disponible en Registro de notas',
      );
    }
    // Los cerrados se pueden consultar, pero solo los habilitados admiten cambios de notas.
    if (operacion === 'registro' && entregable.estado !== estado_entregable.HABILITADO) {
      throw new BadRequestException(
        `No se pueden registrar, modificar ni eliminar notas en un entregable en estado ` +
          `${entregable.estado}. Debe estar HABILITADO`,
      );
    }
    if (entregable.other_entregable.length > 0) {
      throw new BadRequestException('Solo se pueden calificar entregables hoja');
    }
    if (
      operacion === 'registro' &&
      entregable.periodo_academico?.estado !== estado_periodo.ABIERTO
    ) {
      throw new BadRequestException(
        'Solo se pueden registrar calificaciones en un periodo académico ABIERTO',
      );
    }
    const seccion = entregable.asignacion_curso.horario.seccion_grado_anio;
    const matriculas = await this.prisma.matricula.findMany({
      where: { seccion_grado_anio_id: seccion.id, estado: 'CONFIRMADA' },
      include: {
        estudiante: { include: { persona: true } },
        evidencia: { where: { entregable_id: entregableId }, include: { nivel_logro: true } },
      },
      orderBy: { estudiante: { persona: { apellido_paterno: 'asc' } } },
    });
    const nodos = await this.prisma.entregable.findMany({
      where: {
        asignacion_curso_id: entregable.asignacion_curso_id,
        periodo_academico_id: entregable.periodo_academico_id,
        fecha_eliminacion: null,
      },
      select: {
        id: true,
        titulo: true,
        entregable_padre_id: true,
        competencia_id: true,
        competencia: { select: { id: true, nombre: true } },
        entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
      },
    });
    const nodoHoja = nodos.find((nodo) => nodo.id === entregableId);
    const linaje = nodoHoja
      ? resolverLinaje(nodoHoja, new Map(nodos.map((nodo) => [nodo.id, nodo])))
      : { competencias: [], ancestros: [] };
    const coberturas = await this.exoneraciones.verificarCoberturasPorLote(this.prisma, {
      areaCurricularId:
        entregable.asignacion_curso.docente_componente.componente_curricular.area_curricular_id,
      fechaInicio: entregable.periodo_academico.fecha_inicio,
      fechaFin: entregable.periodo_academico.fecha_fin,
      matriculaIds: matriculas.map((matricula) => matricula.id),
      hojas: [
        {
          id: entregableId,
          competenciasIds: linaje.competencias.map(({ id }) => id),
          ancestroIds: linaje.ancestros.map((ancestro) => ancestro.id),
        },
      ],
    });
    const configuracion = seccion.anio_escolar.configuracion_evaluacion;
    const nivelesLogro =
      configuracion?.tipo_registro === tipo_registro.CUALITATIVO
        ? await this.prisma.nivel_logro.findMany({
            orderBy: { orden: 'asc' },
            select: { nombre: true },
          })
        : (configuracion?.equivalencia_nivel_logro.map((e) => ({
            nombre: e.nivel_logro.nombre,
          })) ?? []);
    return {
      asignacionCursoId: entregable.asignacion_curso_id,
      periodoAcademicoId: entregable.periodo_academico_id,
      entregable: {
        id: entregable.id,
        titulo: entregable.titulo,
        fechaLimite: entregable.fecha_limite,
        peso: Number(entregable.peso_componente),
        // La competencia del padre es contexto de consolidación, no una asociación propia de la hoja.
        // La competencia heredada se usa internamente para cobertura y consolidacion, pero no
        // debe presentarse como asociacion directa de la hoja.
        competencia:
          competenciasDe(entregable)
            .map(({ nombre }) => nombre)
            .join(' · ') || null,
        unidad: linaje.ancestros[0]?.titulo ?? null,
        estado: entregable.estado,
      },
      curso: entregable.asignacion_curso.docente_componente.componente_curricular.nombre,
      seccion: `${seccion.grado.nombre} ${seccion.nombre}`,
      anio: seccion.anio_escolar.anio,
      configuracion: configuracion
        ? {
            tipoRegistro: configuracion.tipo_registro,
            minimo: configuracion.valor_minimo === null ? null : Number(configuracion.valor_minimo),
            maximo: configuracion.valor_maximo === null ? null : Number(configuracion.valor_maximo),
            niveles: nivelesLogro.map((nivel) => nivel.nombre),
          }
        : null,
      estudiantes: matriculas.map((matricula) => {
        const evidencia = matricula.evidencia[0];
        const nivel = evidencia?.nivel_logro?.nombre ?? null;
        const cobertura = coberturas.get(claveCobertura(matricula.id, entregableId));
        const tieneExoneracion =
          evidencia?.estado === estado_evidencia.EXONERADO || cobertura?.resultado === 'APLICA';
        return {
          matriculaId: matricula.id,
          codigo: matricula.estudiante.codigo_estudiante,
          nombre:
            `${matricula.estudiante.persona.apellido_paterno}, ` +
            `${matricula.estudiante.persona.nombres}`,
          nota:
            evidencia?.nota_original === null || evidencia?.nota_original === undefined
              ? null
              : Number(evidencia.nota_original),
          nivel,
          estado: tieneExoneracion
            ? estado_evidencia.EXONERADO
            : (evidencia?.estado ?? estado_evidencia.PENDIENTE),
          coberturaExoneracion: cobertura?.resultado ?? 'NO_APLICA',
          motivoExoneracion:
            cobertura?.resultado === 'NO_APLICA' ? null : (cobertura?.motivo ?? null),
        };
      }),
    };
  }

  /**
   * Guarda o elimina calificaciones de los estudiantes en un entregable habilitado
   * @param entregableId Identificador UUID del entregable hoja
   * @param cuentaId Identificador UUID de la cuenta de usuario docente
   * @param dto Objeto con resultados a registrar y matrículas a eliminar
   * @returns Resumen con mensaje y cantidad de registros procesados
   */
  async guardar(
    entregableId: string,
    cuentaId: string,
    dto: GuardarCalificacionesDto,
  ): Promise<GuardarCalificacionesRespuesta> {
    const detalle = await this.obtenerDetalle(entregableId, cuentaId, 'registro');
    const configuracion = detalle.configuracion;
    if (!configuracion) {
      throw new BadRequestException(
        'El año escolar no tiene un sistema de calificación configurado',
      );
    }
    const estudiantes = new Map(detalle.estudiantes.map((e) => [e.matriculaId, e]));
    const resultados = dto.resultados ?? [];
    const eliminaciones = dto.eliminar ?? [];
    if (!resultados.length && !eliminaciones.length) {
      throw new BadRequestException('Ingrese o elimine al menos un resultado');
    }
    const repetidos = resultados
      .map((r) => r.matriculaId)
      .filter((id, index, all) => all.indexOf(id) !== index);
    if (repetidos.length) {
      throw new BadRequestException(`Matrículas repetidas: ${[...new Set(repetidos)].join(', ')}`);
    }

    const errores: string[] = [];
    const registros: {
      matriculaId: string;
      nota: number | null;
      nivel: string | null;
      estado: estado_evidencia;
    }[] = [];
    for (const matriculaId of eliminaciones) {
      const estudiante = estudiantes.get(matriculaId);
      if (!estudiante) {
        errores.push(`Matrícula ${matriculaId}: no pertenece a esta sección`);
      } else if (estudiante.estado !== estado_evidencia.CALIFICADA) {
        errores.push(`${estudiante.nombre}: no tiene un resultado calificado para eliminar`);
      }
      if (eliminaciones.filter((id) => id === matriculaId).length > 1) {
        errores.push(`Matrícula ${matriculaId}: eliminación duplicada`);
      }
    }
    for (const resultado of resultados) {
      const estudiante = estudiantes.get(resultado.matriculaId);
      if (!estudiante) {
        errores.push(`Matrícula ${resultado.matriculaId}: no pertenece a esta sección`);
        continue;
      }
      if (estudiante.estado === estado_evidencia.EXONERADO) {
        errores.push(`${estudiante.nombre}: está exonerado y no requiere nota en este entregable`);
        continue;
      }
      if (configuracion.tipoRegistro === tipo_registro.CUANTITATIVO) {
        let nota: ReturnType<typeof normalizarNotaCuantitativa>;
        try {
          nota = normalizarNotaCuantitativa(resultado.nota);
        } catch (error) {
          errores.push(
            `${estudiante.nombre}: ${error instanceof Error ? error.message : 'la nota no es válida'}`,
          );
          continue;
        }
        registros.push({
          matriculaId: resultado.matriculaId,
          nota: nota?.toNumber() ?? null,
          nivel: null,
          estado: nota ? estado_evidencia.CALIFICADA : estado_evidencia.PENDIENTE,
        });
      } else {
        if (!resultado.nivel || !configuracion.niveles.includes(resultado.nivel)) {
          errores.push(
            `${estudiante.nombre}: seleccione un nivel válido ` +
              `(${configuracion.niveles.join(', ')})`,
          );
          continue;
        }
        registros.push({
          matriculaId: resultado.matriculaId,
          nota: null,
          nivel: resultado.nivel,
          estado: estado_evidencia.CALIFICADA,
        });
      }
    }
    if (errores.length) {
      throw new BadRequestException({
        message: 'Corrija los resultados indicados',
        errors: errores,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await bloquearAsignacionPeriodo(
        tx,
        detalle.asignacionCursoId,
        detalle.periodoAcademicoId,
        'SHARE',
      );
      await asegurarAsignacionPeriodoNoFinalizada(
        tx,
        detalle.asignacionCursoId,
        detalle.periodoAcademicoId,
      );
      const periodo = await tx.periodo_academico.findUnique({
        where: { id: detalle.periodoAcademicoId },
        select: { estado: true },
      });
      if (periodo?.estado !== estado_periodo.ABIERTO) {
        throw new ConflictException(
          'El periodo académico está cerrado y no admite cambios de evidencias',
        );
      }
      for (const matriculaId of eliminaciones) {
        await tx.evidencia.deleteMany({
          where: { matricula_id: matriculaId, entregable_id: entregableId },
        });
      }
      for (const registro of registros) {
        const nivel = registro.nivel
          ? await tx.nivel_logro.findUniqueOrThrow({
              where: { nombre: registro.nivel },
              select: { id: true },
            })
          : null;
        const data = {
          matricula_id: registro.matriculaId,
          entregable_id: entregableId,
          nota_original: registro.nota,
          nivel_logro_id: nivel?.id ?? null,
          estado: registro.estado,
        };
        await tx.evidencia.upsert({
          where: {
            matricula_id_entregable_id: {
              matricula_id: registro.matriculaId,
              entregable_id: entregableId,
            },
          },
          create: data,
          update: {
            nota_original: data.nota_original,
            nivel_logro_id: data.nivel_logro_id,
            estado: data.estado,
            fecha_modificacion: new Date(),
          },
        });
      }
    });

    this.invalidarCache(entregableId);

    // Al actualizar notas de entregables, recalcular situación de los estudiantes
    if (this.promocionService) {
      const ids = [...registros.map((r) => r.matriculaId), ...eliminaciones];
      await this.promocionService.recalcularPorMatriculas(ids);
    }

    return {
      mensaje:
        `${registros.length} resultado(s) guardado(s), ` +
        `${eliminaciones.length} eliminado(s) correctamente`,
      guardados: registros.length,
    };
  }
}
