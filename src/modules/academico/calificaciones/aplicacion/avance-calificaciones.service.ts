import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  estado_asignacion_periodo_enum,
  estado_entregable,
  estado_periodo,
  tipo_registro,
  type Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  ExoneracionesService,
  claveCobertura,
} from '../../exoneraciones/aplicacion/exoneraciones.service.js';
import { SELECCION_COMPETENCIAS_ADICIONALES } from '../../entregables/dominio/competencias-entregable.js';
import { resolverLinaje } from '../../entregables/dominio/linaje-entregable.js';
import {
  calcularAvanceHoja,
  resumirAvanceCurso,
  type AvanceCurso,
  type AvanceHoja,
} from '../dominio/avance-calificaciones.js';

/** Tarjeta de un curso del docente en "Evaluaciones y notas". */
export interface ResumenCursoNotas extends AvanceCurso {
  asignacionCursoId: string;
  curso: string;
  areaCurricular: string | null;
  docente: string;
  grado: string;
  seccion: string;
  anioEscolarId: string;
  anio: number;
  periodoAcademicoId: string;
  periodoOrden: number;
  periodoEstado: estado_periodo;
  estudiantes: number;
  entregablesHoja: number;
  entregablesBorrador: number;
  estadoFinalizacion: estado_asignacion_periodo_enum;
  fechaFinalizacion: Date | null;
}

/** Entregable hoja con su contexto y avance, para calificarlo por curso y bimestre. */
export interface HojaCursoNotas extends Omit<AvanceHoja, 'matriculasIncompletas'> {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: estado_entregable;
  fechaLimite: Date | null;
  pesoComponente: number;
  unidad: { id: string; titulo: string; pesoComponente: number } | null;
  /** Competencia principal, propia o heredada de la unidad. */
  competencia: { id: string; nombre: string } | null;
  /** Todas las competencias que evalúa; la primera es la principal. */
  competencias: { id: string; nombre: string }[];
  /** Falso cuando las competencias son de la unidad que contiene a la hoja. */
  competenciaPropia: boolean;
}

const SELECCION_NODO = {
  id: true,
  titulo: true,
  descripcion: true,
  estado: true,
  fecha_limite: true,
  peso_componente: true,
  entregable_padre_id: true,
  competencia_id: true,
  competencia: { select: { id: true, nombre: true } },
  entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
  other_entregable: { where: { fecha_eliminacion: null }, select: { id: true } },
  evidencia: {
    select: { matricula_id: true, estado: true, nota_original: true, nivel_logro_id: true },
  },
} satisfies Prisma.entregableSelect;

type NodoAvance = Prisma.entregableGetPayload<{ select: typeof SELECCION_NODO }>;

/**
 * Consulta el avance de registro de notas de los cursos del docente por bimestre. Es de solo
 * lectura y no reemplaza a la consolidación de A3 ni a la validación de finalización de A4.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-11-03
 */
@Injectable()
export class AvanceCalificacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exoneraciones: ExoneracionesService,
  ) {}

  /** Resume cada curso del docente en el año y bimestre indicados. */
  async resumirCursos(
    cuentaUsuarioId: string,
    anioEscolarId: string,
    periodoAcademicoId: string,
  ): Promise<ResumenCursoNotas[]> {
    // Son consultas independientes; resolverlas en paralelo evita pagar dos viajes secuenciales
    // al RDS antes de empezar a leer las asignaciones.
    const [docenteId, periodo] = await Promise.all([
      this.docenteId(cuentaUsuarioId),
      this.periodo(periodoAcademicoId),
    ]);
    if (periodo.anio_escolar_id !== anioEscolarId) {
      throw new ConflictException('El periodo académico no pertenece al año escolar indicado');
    }
    const cursos = await this.prisma.asignacion_curso.findMany({
      where: {
        docente_id: docenteId,
        horario: { seccion_grado_anio: { anio_escolar_id: anioEscolarId } },
      },
      select: {
        id: true,
        docente_componente: {
          select: {
            docente: {
              select: { persona: { select: { nombres: true, apellido_paterno: true } } },
            },
            componente_curricular: {
              select: {
                nombre: true,
                area_curricular_id: true,
                area_curricular: { select: { nombre: true } },
              },
            },
          },
        },
        horario: {
          select: {
            seccion_grado_anio: {
              select: {
                id: true,
                nombre: true,
                grado: { select: { nombre: true } },
                anio_escolar: {
                  select: {
                    anio: true,
                    configuracion_evaluacion: { select: { tipo_registro: true } },
                  },
                },
                matricula: { where: { estado: 'CONFIRMADA' }, select: { id: true } },
              },
            },
          },
        },
        entregable: {
          where: { periodo_academico_id: periodoAcademicoId, fecha_eliminacion: null },
          select: SELECCION_NODO,
        },
        estado_asignacion_periodo: {
          where: { periodo_academico_id: periodoAcademicoId },
          select: { estado: true, fecha_finalizacion: true },
        },
      },
    });

    const resumenes = await Promise.all(
      cursos.map(async (curso) => {
        const seccion = curso.horario.seccion_grado_anio;
        const componente = curso.docente_componente.componente_curricular;
        const persona = curso.docente_componente.docente.persona;
        const matriculaIds = seccion.matricula.map((matricula) => matricula.id);
        const hojas = await this.hojasConAvance(
          curso.entregable,
          matriculaIds,
          componente.area_curricular_id,
          periodo,
          seccion.anio_escolar.configuracion_evaluacion?.tipo_registro,
        );
        const finalizacion = curso.estado_asignacion_periodo[0];
        return {
          asignacionCursoId: curso.id,
          curso: componente.nombre,
          areaCurricular: componente.area_curricular?.nombre ?? null,
          docente: `${persona.nombres} ${persona.apellido_paterno}`,
          grado: seccion.grado.nombre,
          seccion: seccion.nombre,
          anioEscolarId,
          anio: seccion.anio_escolar.anio,
          periodoAcademicoId,
          periodoOrden: periodo.orden,
          periodoEstado: periodo.estado,
          estudiantes: matriculaIds.length,
          entregablesHoja: hojas.evaluables.length,
          entregablesBorrador: hojas.borradores,
          estadoFinalizacion: finalizacion?.estado ?? estado_asignacion_periodo_enum.EN_PROCESO,
          fechaFinalizacion: finalizacion?.fecha_finalizacion ?? null,
          ...resumirAvanceCurso(
            hojas.evaluables.map(({ avance }) => avance),
            matriculaIds,
          ),
        };
      }),
    );
    return resumenes.sort(
      (a, b) =>
        a.curso.localeCompare(b.curso) ||
        a.grado.localeCompare(b.grado) ||
        a.seccion.localeCompare(b.seccion),
    );
  }

  /** Lista las hojas publicadas de un curso y bimestre con unidad, competencia y avance. */
  async listarHojas(
    cuentaUsuarioId: string,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<HojaCursoNotas[]> {
    const docenteId = await this.docenteId(cuentaUsuarioId);
    const periodo = await this.periodo(periodoAcademicoId);
    const curso = await this.prisma.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      select: {
        docente_id: true,
        docente_componente: {
          select: { componente_curricular: { select: { area_curricular_id: true } } },
        },
        horario: {
          select: {
            seccion_grado_anio: {
              select: {
                anio_escolar_id: true,
                anio_escolar: {
                  select: { configuracion_evaluacion: { select: { tipo_registro: true } } },
                },
                matricula: { where: { estado: 'CONFIRMADA' }, select: { id: true } },
              },
            },
          },
        },
        entregable: {
          where: { periodo_academico_id: periodoAcademicoId, fecha_eliminacion: null },
          select: SELECCION_NODO,
          orderBy: { fecha_creacion: 'asc' },
        },
      },
    });
    if (!curso) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }
    if (curso.docente_id !== docenteId) {
      throw new ForbiddenException('El docente no es titular de la asignación de curso');
    }
    const seccion = curso.horario.seccion_grado_anio;
    if (seccion.anio_escolar_id !== periodo.anio_escolar_id) {
      throw new ConflictException(
        'La asignación de curso y el periodo académico pertenecen a años escolares distintos',
      );
    }
    const { evaluables } = await this.hojasConAvance(
      curso.entregable,
      seccion.matricula.map((matricula) => matricula.id),
      curso.docente_componente.componente_curricular.area_curricular_id,
      periodo,
      seccion.anio_escolar.configuracion_evaluacion?.tipo_registro,
    );
    return evaluables.map(({ nodo, linaje, unidad, avance }) => ({
      total: avance.total,
      calificados: avance.calificados,
      exonerados: avance.exonerados,
      pendientes: avance.pendientes,
      noVerificables: avance.noVerificables,
      id: nodo.id,
      titulo: nodo.titulo,
      descripcion: nodo.descripcion,
      estado: nodo.estado,
      fechaLimite: nodo.fecha_limite,
      pesoComponente: Number(nodo.peso_componente),
      unidad,
      // La competencia del padre sirve para consolidación/cobertura, pero no es competencia
      // propia de la hoja hija y no debe mostrarse como tal en Registro de notas.
      competencia: linaje.competencia,
      competencias: linaje.competencias,
      competenciaPropia: linaje.competenciaPropia,
    }));
  }

  private async hojasConAvance(
    nodos: NodoAvance[],
    matriculaIds: string[],
    areaCurricularId: string | null,
    periodo: { fecha_inicio: Date; fecha_fin: Date },
    tipoRegistro: tipo_registro | undefined,
  ) {
    const porId = new Map(nodos.map((nodo) => [nodo.id, nodo]));
    const hojas = nodos.filter((nodo) => nodo.other_entregable.length === 0);
    const publicadas = hojas
      .filter((nodo) => nodo.estado !== estado_entregable.BORRADOR)
      .map((nodo) => ({ nodo, linaje: resolverLinaje(nodo, porId) }));
    const coberturas = await this.exoneraciones.verificarCoberturasPorLote(this.prisma, {
      areaCurricularId,
      fechaInicio: periodo.fecha_inicio,
      fechaFin: periodo.fecha_fin,
      matriculaIds,
      hojas: publicadas.map(({ nodo, linaje }) => ({
        id: nodo.id,
        competenciasIds: linaje.competencias.map(({ id }) => id),
        ancestroIds: linaje.ancestros.map((ancestro) => ancestro.id),
      })),
    });
    return {
      borradores: hojas.length - publicadas.length,
      evaluables: publicadas.map(({ nodo, linaje }) => {
        const padre = linaje.ancestros[0] ? porId.get(linaje.ancestros[0].id) : undefined;
        return {
          nodo,
          linaje,
          unidad: padre
            ? { id: padre.id, titulo: padre.titulo, pesoComponente: Number(padre.peso_componente) }
            : null,
          avance: calcularAvanceHoja(
            matriculaIds,
            new Map(nodo.evidencia.map((evidencia) => [evidencia.matricula_id, evidencia])),
            (matriculaId) =>
              coberturas.get(claveCobertura(matriculaId, nodo.id))?.resultado ?? 'NO_APLICA',
            tipoRegistro ?? tipo_registro.CUANTITATIVO,
          ),
        };
      }),
    };
  }

  private async periodo(periodoAcademicoId: string) {
    const periodo = await this.prisma.periodo_academico.findUnique({
      where: { id: periodoAcademicoId },
      select: {
        anio_escolar_id: true,
        orden: true,
        estado: true,
        fecha_inicio: true,
        fecha_fin: true,
      },
    });
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    return periodo;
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
}
