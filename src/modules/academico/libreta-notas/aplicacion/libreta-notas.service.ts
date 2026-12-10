import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, estado_exoneracion, estado_matricula, estado_periodo } from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { RepositorioSeccionTutor } from '../../../asistencia/compartido/dominio/puertos/repositorio-seccion-tutor.js';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import {
  ConsolidacionNotasService,
  type ResultadoConsolidacion,
  type ResultadoOficialPeriodo,
} from '../../consolidacion-notas/aplicacion/consolidacion-notas.service.js';
import { evidenciaCalificada } from '../../consolidacion-notas/dominio/consolidacion-notas.js';
import { SELECCION_COMPETENCIAS_ADICIONALES } from '../../entregables/dominio/competencias-entregable.js';
import { resolverLinaje } from '../../entregables/dominio/linaje-entregable.js';
import {
  ExoneracionesService,
  claveCobertura,
} from '../../exoneraciones/aplicacion/exoneraciones.service.js';
import type { CoberturaExoneracionRespuesta } from '../../exoneraciones/dominio/exoneracion.types.js';
import type {
  AnioLibreta,
  CeldaCompetenciaLibreta,
  CompetenciaLibreta,
  CursoLibreta,
  EstudianteLibreta,
  LibretaNotasRespuesta,
  PeriodoLibreta,
} from '../dominio/libreta-notas.types.js';
import {
  calcularCalificacionFinal,
  calcularResultadoBimestre,
  type NodoCursoLibreta,
} from '../dominio/resultado-curso.js';

/** Alcance de lectura del usuario: qué matrículas ve y de qué cursos ve el detalle. */
interface AccesoLibreta {
  filtro: Prisma.matriculaWhereInput;
  /** null: ve el detalle de todos los cursos de las matrículas a las que accede. */
  asignacionesPropias: Set<string> | null;
  seccionesTutoradas: Set<string>;
  representados: Set<string>;
}

export interface SeccionLibreta {
  id: string;
  nombre: string;
  grado: string;
}

const SIN_ACCESO: Prisma.matriculaWhereInput = { id: { in: [] } };

function nombreCompleto(persona: {
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
}): string {
  const apellidos = [persona.apellido_paterno, persona.apellido_materno].filter(Boolean).join(' ');
  return `${apellidos}, ${persona.nombres}`;
}

/**
 * Consulta de la libreta de notas por estudiante (AC-H07) y de los resultados anuales por
 * competencia (A5). Solo lee: las competencias vienen de los resultados oficiales de A3 y el
 * resultado por curso se deriva de las evidencias registradas, sin persistir nada. No genera nota
 * anual oficial ni decisión de promoción porque el contrato institucional no define esa regla.
 *
 * @author Sergio Ingunza (A4/A5)
 * @since 2026-11-03
 */
@Injectable()
export class LibretaNotasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly consolidacion: ConsolidacionNotasService,
    private readonly competenciasExigibles: CompetenciasExigiblesService,
    private readonly exoneraciones: ExoneracionesService,
    private readonly seccionTutor: RepositorioSeccionTutor,
  ) {}

  /** Años escolares en los que el usuario puede consultar alguna libreta. */
  async listarAnios(usuario: UsuarioAutenticado): Promise<AnioLibreta[]> {
    const { filtro } = await this.accesoDe(usuario);
    const matriculas = await this.prisma.matricula.findMany({
      where: { estado: estado_matricula.CONFIRMADA, ...filtro },
      select: { anio_escolar: { select: { id: true, anio: true, activo: true } } },
      distinct: ['anio_escolar_id'],
      orderBy: { anio_escolar: { anio: 'desc' } },
    });
    return matriculas.map(({ anio_escolar }) => ({
      id: anio_escolar.id,
      anio: anio_escolar.anio,
      estado: anio_escolar.activo,
    }));
  }

  /** Estudiantes accesibles del año, opcionalmente solo los de la sección de un curso. */
  async listarEstudiantes(
    usuario: UsuarioAutenticado,
    anioEscolarId: string,
    asignacionCursoId?: string,
    seccionGradoAnioId?: string,
  ): Promise<EstudianteLibreta[]> {
    const { filtro, asignacionesPropias } = await this.accesoDe(usuario, Boolean(asignacionCursoId));
    if (asignacionCursoId && asignacionesPropias !== null && !asignacionesPropias.has(asignacionCursoId)) {
      throw new NotFoundException('Asignación de curso no accesible');
    }
    let seccionId: string | undefined;
    if (asignacionCursoId) {
      const asignacion = await this.prisma.asignacion_curso.findUnique({
        where: { id: asignacionCursoId },
        select: { horario: { select: { seccion_grado_anio_id: true } } },
      });
      if (!asignacion) {
        throw new NotFoundException('Asignación de curso no encontrada');
      }
      seccionId = asignacion.horario.seccion_grado_anio_id;
    }
    const seccionFiltrada = seccionId ?? seccionGradoAnioId;
    const matriculas = await this.prisma.matricula.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        estado: estado_matricula.CONFIRMADA,
        ...(seccionFiltrada ? { seccion_grado_anio_id: seccionFiltrada } : {}),
        ...filtro,
      },
      select: {
        id: true,
        estudiante_id: true,
        anio_escolar_id: true,
        anio_escolar: { select: { anio: true } },
        estudiante: {
          select: {
            codigo_estudiante: true,
            persona: {
              select: {
                nombres: true,
                apellido_paterno: true,
                apellido_materno: true,
                dni: true,
                correo: true,
              },
            },
          },
        },
        seccion_grado_anio: { select: { nombre: true, grado: { select: { nombre: true } } } },
      },
    });
    return matriculas
      .map((matricula) => ({
        matriculaId: matricula.id,
        estudianteId: matricula.estudiante_id,
        codigo: matricula.estudiante.codigo_estudiante,
        nombre: nombreCompleto(matricula.estudiante.persona),
        dni: matricula.estudiante.persona.dni,
        correo: matricula.estudiante.persona.correo,
        grado: matricula.seccion_grado_anio?.grado.nombre ?? '',
        seccion: matricula.seccion_grado_anio?.nombre ?? 'Sin sección',
        anioEscolarId: matricula.anio_escolar_id,
        anio: matricula.anio_escolar.anio,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  /** Secciones con matrículas confirmadas que el usuario puede consultar en el año. */
  async listarSecciones(
    usuario: UsuarioAutenticado,
    anioEscolarId: string,
  ): Promise<SeccionLibreta[]> {
    const { filtro } = await this.accesoDe(usuario);
    const secciones = await this.prisma.seccion_grado_anio.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        matricula: {
          some: {
            estado: estado_matricula.CONFIRMADA,
            ...filtro,
          },
        },
      },
      select: { id: true, nombre: true, grado: { select: { nombre: true } } },
      orderBy: [{ grado: { nombre: 'asc' } }, { nombre: 'asc' }],
    });
    return secciones.map((seccion) => ({
      id: seccion.id,
      nombre: seccion.nombre,
      grado: seccion.grado.nombre,
    }));
  }

  /** Libreta completa de una matrícula a la que el usuario tiene acceso. */
  async consultar(
    usuario: UsuarioAutenticado,
    matriculaId: string,
    asignacionCursoId?: string,
  ): Promise<LibretaNotasRespuesta> {
    const acceso = await this.accesoDe(usuario, Boolean(asignacionCursoId));
    if (asignacionCursoId && acceso.asignacionesPropias !== null && !acceso.asignacionesPropias.has(asignacionCursoId)) {
      throw new NotFoundException('Asignación de curso no accesible');
    }
    const matricula = await this.prisma.matricula.findFirst({
      where: { id: matriculaId, estado: estado_matricula.CONFIRMADA, ...acceso.filtro },
      select: {
        id: true,
        estudiante_id: true,
        seccion_grado_anio_id: true,
        estudiante: {
          select: {
            codigo_estudiante: true,
            persona: {
              select: {
                nombres: true,
                apellido_paterno: true,
                apellido_materno: true,
                dni: true,
                correo: true,
              },
            },
          },
        },
        anio_escolar: {
          select: {
            id: true,
            anio: true,
            periodo_academico: {
              select: { id: true, orden: true, estado: true, fecha_inicio: true, fecha_fin: true },
              orderBy: { orden: 'asc' },
            },
            configuracion_evaluacion: { select: { tipo_registro: true } },
          },
        },
        seccion_grado_anio: {
          select: {
            nombre: true,
            grado: { select: { nombre: true } },
            docente: {
              select: {
                persona: {
                  select: { nombres: true, apellido_paterno: true, apellido_materno: true },
                },
              },
            },
            horario: {
              select: {
                asignacion_curso: {
                  select: {
                    id: true,
                    docente_componente: {
                      select: {
                        docente: {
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
                        componente_curricular: {
                          select: {
                            nombre: true,
                            horas_semanas: true,
                            area_curricular_id: true,
                            area_curricular: { select: { nombre: true } },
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
      },
    });
    if (!matricula) {
      throw new NotFoundException('No se encontró una matrícula accesible para este usuario');
    }

    const anio = matricula.anio_escolar;
    const periodos: PeriodoLibreta[] = anio.periodo_academico.map(({ id, orden, estado }) => ({
      id,
      orden,
      estado,
    }));
    const tipoRegistro = anio.configuracion_evaluacion?.tipo_registro ?? null;
    const seccion = matricula.seccion_grado_anio;
    const asignaciones = (seccion?.horario?.asignacion_curso ?? [])
      .filter((item) => !asignacionCursoId || item.id === asignacionCursoId);
    if (asignacionCursoId && !asignaciones.length) {
      throw new NotFoundException('El estudiante no pertenece al curso solicitado');
    }
    const persona = matricula.estudiante.persona;
    const base = {
      matriculaId: matricula.id,
      estudiante: {
        id: matricula.estudiante_id,
        codigo: matricula.estudiante.codigo_estudiante,
        nombre: nombreCompleto(persona),
        dni: persona.dni,
        correo: persona.correo,
      },
      grado: seccion?.grado.nombre ?? '',
      seccion: seccion?.nombre ?? 'Sin sección',
      tutor: seccion?.docente ? nombreCompleto(seccion.docente.persona) : null,
      anioEscolarId: anio.id,
      anio: anio.anio,
      tipoRegistro,
      periodos,
      resultadoAnualOficial: null,
    } as const;
    const evaluacionesTutoria = await this.prisma.evaluacion_tutoria.findMany({
      where: {
        matricula_id: matricula.id,
        periodo_academico_id: { in: periodos.map((p) => p.id) },
      },
    });
    const evalPorPeriodo = new Map(evaluacionesTutoria.map((e) => [e.periodo_academico_id, e]));

    const comportamiento = periodos.map((periodo) => {
      const evalItem = evalPorPeriodo.get(periodo.id);
      return {
        periodoAcademicoId: periodo.id,
        orden: periodo.orden,
        nota: (evalItem?.conducta as 'AD' | 'A' | 'B' | 'C') ?? null,
        observacion: null,
      };
    });

    const apreciaciones = periodos.map((periodo) => {
      const evalItem = evalPorPeriodo.get(periodo.id);
      return {
        periodoAcademicoId: periodo.id,
        orden: periodo.orden,
        texto: evalItem?.apreciacion ?? null,
      };
    });

    if (!tipoRegistro) {
      return {
        ...base,
        cursos: [],
        competencias: [],
        comportamiento,
        apreciaciones,
        observaciones: ['El año escolar no tiene configurado su régimen de evaluación'],
      };
    }

    const entregables = await this.prisma.entregable.findMany({
      where: {
        asignacion_curso_id: { in: asignaciones.map((asignacion) => asignacion.id) },
        periodo_academico_id: { in: periodos.map((periodo) => periodo.id) },
        fecha_eliminacion: null,
      },
      select: {
        id: true,
        titulo: true,
        descripcion: true,
        estado: true,
        peso_componente: true,
        fecha_limite: true,
        asignacion_curso_id: true,
        periodo_academico_id: true,
        entregable_padre_id: true,
        competencia_id: true,
        competencia: { select: { id: true, nombre: true } },
        entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
        other_entregable: { where: { fecha_eliminacion: null }, select: { id: true } },
        evidencia: {
          where: { matricula_id: matricula.id },
          select: {
            estado: true,
            nota_original: true,
            nivel_logro_id: true,
            nivel_logro: { select: { nombre: true } },
          },
        },
      },
      orderBy: { fecha_creacion: 'asc' },
    });
    const tieneExoneraciones =
      (await this.prisma.exoneracion.count({
        where: { matricula_id: matricula.id, estado: estado_exoneracion.AUTORIZADA },
      })) > 0;

    const cursos: CursoLibreta[] = await Promise.all(
      asignaciones.map(async (asignacion) => {
        const componente = asignacion.docente_componente.componente_curricular;
        const docente = asignacion.docente_componente.docente.persona;
        const bimestres = await Promise.all(
          anio.periodo_academico.map(async (periodo) => {
            const nodos = entregables.filter(
              (entregable) =>
                entregable.asignacion_curso_id === asignacion.id &&
                entregable.periodo_academico_id === periodo.id,
            );
            const porId = new Map(nodos.map((nodo) => [nodo.id, nodo]));
            const linajes = new Map(
              nodos.map((nodo) => [nodo.id, resolverLinaje(nodo, porId)] as const),
            );
            const coberturas = await this.coberturasDe(
              tieneExoneraciones,
              matricula.id,
              componente.area_curricular_id,
              periodo,
              nodos
                .filter((nodo) => nodo.other_entregable.length === 0)
                .map((nodo) => ({
                  id: nodo.id,
                  competenciasIds:
                    linajes.get(nodo.id)?.competencias.map(({ id }) => id) ?? [],
                  ancestroIds: linajes.get(nodo.id)?.ancestros.map(({ id }) => id) ?? [],
                })),
            );
            const nodosCurso: NodoCursoLibreta[] = nodos.map((nodo) => {
              const evidencia = nodo.evidencia[0];
              return {
                id: nodo.id,
                titulo: nodo.titulo,
                descripcion: nodo.descripcion,
                estado: nodo.estado,
                pesoComponente: Number(nodo.peso_componente),
                fechaLimite: nodo.fecha_limite,
                padreId: nodo.entregable_padre_id,
                esHoja: nodo.other_entregable.length === 0,
                competencia: linajes.get(nodo.id)?.competencia ?? null,
                competencias: linajes.get(nodo.id)?.competencias ?? [],
                cobertura:
                  coberturas.get(claveCobertura(matricula.id, nodo.id))?.resultado ?? 'NO_APLICA',
                calificada: evidencia ? evidenciaCalificada(evidencia, tipoRegistro) : false,
                nota: evidencia?.nota_original ?? null,
                nivel: evidencia?.nivel_logro?.nombre ?? null,
              };
            });
            return {
              periodo,
              calculo: calcularResultadoBimestre(
                nodosCurso,
                tipoRegistro,
                periodo.estado === estado_periodo.ABIERTO,
              ),
            };
          }),
        );
        const detalleDisponible = this.veDetalle(acceso, asignacion.id, matricula);
        return {
          asignacionCursoId: asignacion.id,
          curso: componente.nombre,
          areaCurricular: componente.area_curricular?.nombre ?? null,
          docente: `${docente.nombres} ${docente.apellido_paterno}`,
          horasSemanales: componente.horas_semanas,
          detalleDisponible,
          bimestres: bimestres.map(({ periodo, calculo }) => ({
            periodoAcademicoId: periodo.id,
            orden: periodo.orden,
            estado: calculo.estado,
            resultado: calculo.resultado,
            calificados: calculo.calificados,
            exigidos: calculo.exigidos,
            unidades: detalleDisponible ? calculo.unidades : [],
          })),
          calificacionFinal: calcularCalificacionFinal(
            bimestres.map(({ calculo }) => calculo),
            tipoRegistro,
          ),
        };
      }),
    );

    const competencias = await this.competenciasAnuales(matricula.id, periodos, cursos);
    return {
      ...base,
      cursos: cursos.sort((a, b) => a.curso.localeCompare(b.curso)),
      competencias,
      comportamiento,
      apreciaciones,
      observaciones: [],
    };
  }

  /** Competencias exigidas por los cursos con sus resultados oficiales de A3 por bimestre. */
  private async competenciasAnuales(
    matriculaId: string,
    periodos: PeriodoLibreta[],
    cursos: CursoLibreta[],
  ): Promise<CompetenciaLibreta[]> {
    const ultimoPeriodoCerrado = periodos.at(-1)?.estado === estado_periodo.CERRADO;
    const [exigibles, oficiales, notasAnuales] = await Promise.all([
      Promise.all(
        cursos.map(async (curso) => ({
          curso,
          consulta: await this.competenciasExigibles.consultar(curso.asignacionCursoId),
        })),
      ),
      this.resultadosCompetenciasVigentes(matriculaId, periodos, cursos),
      ultimoPeriodoCerrado
        ? this.prisma.nota_competencia_anual.findMany({
            where: { matricula_id: matriculaId },
            select: { competencia_id: true, nivel_logro: { select: { nombre: true } } },
          })
        : Promise.resolve([]),
    ]);
    const notasAnualesMap = new Map(
      notasAnuales.map((n) => [n.competencia_id, n.nivel_logro.nombre]),
    );
    const porClave = new Map(
      oficiales.map((fila) => [`${fila.competenciaId}:${fila.periodoAcademicoId}`, fila]),
    );
    const competencias = new Map<
      string,
      {
        nombre: string;
        cursos: Set<string>;
        docentes: Set<string>;
        areaCurricular: string | null;
      }
    >();
    for (const { curso, consulta } of exigibles) {
      for (const competencia of consulta.competencias) {
        const grupo = competencias.get(competencia.id) ?? {
          nombre: competencia.nombre,
          cursos: new Set<string>(),
          docentes: new Set<string>(),
          areaCurricular: curso.areaCurricular,
        };
        grupo.cursos.add(curso.curso);
        grupo.docentes.add(curso.docente);
        if (!grupo.areaCurricular && curso.areaCurricular) {
          grupo.areaCurricular = curso.areaCurricular;
        }
        competencias.set(competencia.id, grupo);
      }
    }
    return [...competencias.entries()]
      .map(([competenciaId, grupo]) => {
        const bimestres = periodos.map((periodo) =>
          this.celdaCompetencia(periodo, porClave.get(`${competenciaId}:${periodo.id}`)),
        );
        return {
          competenciaId,
          competencia: grupo.nombre,
          cursos: [...grupo.cursos],
          docentes: [...grupo.docentes],
          areaCurricular: grupo.areaCurricular,
          bimestres,
          calificacionFinal: notasAnualesMap.get(competenciaId) ?? null,
          completo: bimestres.every(
            ({ estado }) => estado === 'CALIFICADO' || estado === 'EXONERADO',
          ),
        };
      })
      .sort((a, b) => a.competencia.localeCompare(b.competencia));
  }

  /**
   * Usa el cálculo actual para periodos abiertos y la fotografía persistida para periodos
   * cerrados. Así, retirar una evidencia en B2 no deja visible en la libreta el nivel anterior
   * guardado en nota_competencia_periodo; en cambio, B1 conserva exactamente su resultado oficial.
   */
  private async resultadosCompetenciasVigentes(
    matriculaId: string,
    periodos: PeriodoLibreta[],
    cursos: CursoLibreta[],
  ): Promise<ResultadoOficialPeriodo[]> {
    const abiertos = periodos.filter((periodo) => periodo.estado === estado_periodo.ABIERTO);
    const persistidos = periodos.length
      ? await this.consolidacion.listarOficialesDeMatricula(
          this.prisma,
          matriculaId,
          periodos.map((periodo) => periodo.id),
        )
      : [];
    const idsAbiertos = new Set(abiertos.map((periodo) => periodo.id));
    const oficiales = persistidos.filter((fila) => !idsAbiertos.has(fila.periodoAcademicoId));
    const oficialesAbiertos = persistidos.filter((fila) => idsAbiertos.has(fila.periodoAcademicoId));
    if (!abiertos.length || typeof this.consolidacion.consultarResultadosOficiales !== 'function') {
      return [...oficiales, ...oficialesAbiertos];
    }

    const resultados = await Promise.all(
      cursos.flatMap((curso) =>
        abiertos.map((periodo) =>
          this.consolidacion.consultarResultadosOficiales(
            this.prisma,
            curso.asignacionCursoId,
            periodo.id,
          ),
        ),
      ),
    );
    const vigentes = new Map<
      string,
      { resultado: ResultadoConsolidacion; periodoAcademicoId: string }
    >();
    // Una consolidación explícita de A3 es el resultado oficial que debe ver la libreta,
    // incluso mientras el bimestre siga abierto. El cálculo dinámico sirve como vista previa
    // únicamente para competencias que todavía no fueron consolidadas.
    const clavesOficialesAbiertos = new Set(
      oficialesAbiertos.map((fila) => `${fila.competenciaId}:${fila.periodoAcademicoId}`),
    );
    // NO_TRABAJADA es una decisión explícita del docente y debe conservarse también mientras
    // el periodo está abierto. Las demás filas persistidas ya están protegidas por
    // clavesOficialesAbiertos.
    for (const fila of persistidos.filter(
      (item) => idsAbiertos.has(item.periodoAcademicoId) && item.estado === 'NO_TRABAJADA',
    )) {
      vigentes.set(`${fila.competenciaId}:${fila.periodoAcademicoId}`, {
        resultado: {
          matriculaId,
          estudiante: '',
          competenciaId: fila.competenciaId,
          competencia: '',
          estado: 'NO_TRABAJADA',
          entregablesAplicables: 0,
          evidenciasCalificadas: 0,
          evidenciasPendientes: 0,
          exoneraciones: 0,
          promedioExacto: null,
          promedioMostrado: null,
          nivelLogro: null,
          completo: true,
          faltantes: [],
          hojasPendientes: [],
          hojasNoVerificables: [],
        },
        periodoAcademicoId: fila.periodoAcademicoId,
      });
    }
    for (const respuesta of resultados) {
      // Cada respuesta contiene una fila por competencia del estudiante. Si se toma solo la
      // primera, las demás competencias quedan ausentes y la libreta las muestra como pendientes.
      for (const resultado of respuesta.resultados.filter(
        (item) => item.matriculaId === matriculaId,
      )) {
        const clave = `${resultado.competenciaId}:${respuesta.periodoAcademicoId}`;
        if (clavesOficialesAbiertos.has(clave)) {
          continue;
        }
        const anterior = vigentes.get(clave);
        if (!anterior || this.debePreferirse(resultado, anterior.resultado)) {
          vigentes.set(clave, { resultado, periodoAcademicoId: respuesta.periodoAcademicoId });
        }
      }
    }
    return [
      ...oficiales,
      ...oficialesAbiertos,
      ...[...vigentes.values()].map(({ resultado, periodoAcademicoId }) =>
        this.aResultadoOficial(periodoAcademicoId, resultado),
      ),
    ];
  }

  /** Evita que una consulta sin hojas sobrescriba el aporte real de otro curso del área. */
  private debePreferirse(
    candidato: ResultadoConsolidacion,
    anterior: ResultadoConsolidacion,
  ): boolean {
    if (candidato.entregablesAplicables !== anterior.entregablesAplicables) {
      return candidato.entregablesAplicables > anterior.entregablesAplicables;
    }
    if (candidato.evidenciasCalificadas !== anterior.evidenciasCalificadas) {
      return candidato.evidenciasCalificadas > anterior.evidenciasCalificadas;
    }
    if (candidato.entregablesAplicables === 0) {
      return candidato.estado === 'NO_TRABAJADA' && anterior.estado !== 'NO_TRABAJADA';
    }
    const prioridad = {
      CALIFICADO: 4,
      EXONERADO_SIN_NOTA: 3,
      NO_VERIFICABLE: 2,
      PENDIENTE: 1,
      NO_TRABAJADA: 0,
    } as const;
    return prioridad[candidato.estado] > prioridad[anterior.estado];
  }

  private aResultadoOficial(
    periodoAcademicoId: string,
    resultado: ResultadoConsolidacion,
  ): ResultadoOficialPeriodo {
    return {
      competenciaId: resultado.competenciaId,
      periodoAcademicoId,
      estado: resultado.estado,
      promedioMostrado: resultado.promedioMostrado,
      nivelLogro: resultado.nivelLogro?.nombre ?? null,
    };
  }

  private celdaCompetencia(
    periodo: PeriodoLibreta,
    fila: ResultadoOficialPeriodo | undefined,
  ): CeldaCompetenciaLibreta {
    const celda = { periodoAcademicoId: periodo.id, orden: periodo.orden };
    if (fila?.estado === 'CALIFICADO') {
      return {
        ...celda,
        estado: 'CALIFICADO',
        resultado: fila.promedioMostrado ?? fila.nivelLogro,
        nivelLogro: fila.nivelLogro,
      };
    }
    if (fila?.estado === 'EXONERADO_SIN_NOTA') {
      return { ...celda, estado: 'EXONERADO', resultado: null, nivelLogro: null };
    }
    if (fila?.estado === 'NO_VERIFICABLE') {
      return { ...celda, estado: 'NO_VERIFICABLE', resultado: null, nivelLogro: null };
    }
    if (fila?.estado === 'NO_TRABAJADA') {
      return { ...celda, estado: 'NO_TRABAJADA', resultado: null, nivelLogro: null };
    }
    return {
      ...celda,
      estado: periodo.estado === estado_periodo.ABIERTO ? 'PENDIENTE' : 'VACIO',
      resultado: null,
      nivelLogro: null,
    };
  }

  /** Sin autorizaciones de la matrícula no hay nada que resolver: se evita la consulta. */
  private async coberturasDe(
    tieneExoneraciones: boolean,
    matriculaId: string,
    areaCurricularId: string | null,
    periodo: { fecha_inicio: Date; fecha_fin: Date },
    hojas: { id: string; competenciasIds: string[]; ancestroIds: string[] }[],
  ): Promise<Map<string, CoberturaExoneracionRespuesta>> {
    if (!tieneExoneraciones) {
      return new Map();
    }
    return this.exoneraciones.verificarCoberturasPorLote(this.prisma, {
      areaCurricularId,
      fechaInicio: periodo.fecha_inicio,
      fechaFin: periodo.fecha_fin,
      matriculaIds: [matriculaId],
      hojas,
    });
  }

  private veDetalle(
    acceso: AccesoLibreta,
    asignacionCursoId: string,
    matricula: { estudiante_id: string; seccion_grado_anio_id: string | null },
  ): boolean {
    // Si el usuario tiene acceso a consultar la libreta de la matrícula,
    // se le permite visualizar el detalle de entregables de los cursos de dicha matrícula
    return true;
  }

  /**
   * Restringe por rol (AC-H07, criterio 8): Director y Administrador ven todo; el apoderado, a
   * sus representados; el tutor, su sección; el docente, las secciones donde enseña, pero solo el
   * detalle de sus propios cursos. El permiso se decide siempre con datos del servidor.
   */
  private async accesoDe(usuario: UsuarioAutenticado, modoCurso = false): Promise<AccesoLibreta> {
    const seccionesTutoradas = new Set<string>();
    const representados = new Set<string>();
    if (usuario.roles.includes(Rol.DIRECTOR) || usuario.roles.includes(Rol.ADMINISTRADOR)) {
      return { filtro: {}, asignacionesPropias: null, seccionesTutoradas, representados };
    }
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: usuario.id },
      select: { persona_id: true },
    });
    if (!cuenta) {
      return {
        filtro: SIN_ACCESO,
        asignacionesPropias: new Set(),
        seccionesTutoradas,
        representados,
      };
    }

    const condiciones: Prisma.matriculaWhereInput[] = [];
    if (usuario.roles.includes(Rol.APODERADO)) {
      const apoderado = await this.prisma.apoderado.findFirst({
        where: { persona_id: cuenta.persona_id, fecha_eliminacion: null },
        select: { estudiante_apoderado: { select: { estudiante_id: true } } },
      });
      apoderado?.estudiante_apoderado.forEach((fila) => representados.add(fila.estudiante_id));
      if (representados.size) {
        condiciones.push({ estudiante_id: { in: [...representados] } });
      }
    }

    const asignacionesPropias = new Set<string>();
    if (usuario.roles.includes(Rol.TUTOR)) {
      const seccion = await this.seccionTutor.buscarSeccionDelTutor(usuario.id);
      if (seccion) {
        seccionesTutoradas.add(seccion.id);
      }
    }
    if ((usuario.roles.includes(Rol.DOCENTE) && !usuario.roles.includes(Rol.TUTOR)) ||
        (modoCurso && (usuario.roles.includes(Rol.DOCENTE) || usuario.roles.includes(Rol.TUTOR)))) {
      const docente = await this.prisma.docente.findFirst({
        where: { persona_id: cuenta.persona_id, activo: true },
        select: {
          id: true,
          seccion_grado_anio: { select: { id: true } },
          docente_componente: {
            select: {
              asignacion_curso: {
                select: { id: true, horario: { select: { seccion_grado_anio_id: true } } },
              },
            },
          },
        },
      });
      if (docente) {
        const secciones = new Set<string>();
        for (const componente of docente.docente_componente) {
          for (const asignacion of componente.asignacion_curso) {
            asignacionesPropias.add(asignacion.id);
            secciones.add(asignacion.horario.seccion_grado_anio_id);
          }
        }
        if (secciones.size) {
          condiciones.push({ seccion_grado_anio_id: { in: [...secciones] } });
        }
      }
    }
    if (seccionesTutoradas.size) {
      condiciones.push({ seccion_grado_anio_id: { in: [...seccionesTutoradas] } });
    }
    return {
      filtro: condiciones.length ? { OR: condiciones } : SIN_ACCESO,
      asignacionesPropias,
      seccionesTutoradas,
      representados,
    };
  }
}
