import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  competenciasUnicas,
  coberturaAnualSuficiente,
  exoneracionCubreAnio,
  seleccionarNivelAnual,
  type NotaPeriodoAnual,
} from '../dominio/seleccionar-nivel-anual.js';

type Cliente = Prisma.TransactionClient | PrismaService;
type Filtros = { seccionGradoAnioId?: string; matriculaId?: string };
export interface BloqueoConsolidacionAnual {
  matriculaId: string;
  estudiante: string;
  grado: string;
  seccion: string;
  competencia: string;
  area: string;
  bloqueos: string[];
}
type Resultado = {
  matriculaId: string;
  estudiante: string;
  codigoEstudiante: string;
  grado: string;
  seccion: string;
  competenciaId: string;
  competencia: string;
  area: string;
  estado: 'CONSOLIDABLE' | 'EXONERADA_ANUAL' | 'BLOQUEADA';
  nivelRecomendado: string | null;
  nivelPersistido: string | null;
  registradoPor: string | null;
  valorOrdinal: number | null;
  periodoOrigen: number | null;
  notasPeriodos: Array<{ orden: number; estado: string; nivelLogro: string | null }>;
  advertencias: string[];
  bloqueos: string[];
};

@Injectable()
export class ConsolidacionAnualService {
  constructor(private readonly prisma: PrismaService) {}

  async previsualizar(anioEscolarId: string, filtros: Filtros = {}) {
    return this.calcular(this.prisma, anioEscolarId, filtros, false);
  }

  async consolidar(anioEscolarId: string, usuarioId: string) {
    return this.prisma.$transaction(
      async (tx) => this.consolidarAutomaticamente(tx, anioEscolarId, usuarioId),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 120000,
      },
    );
  }

  async validarParaCierre(anioEscolarId: string, cliente: Cliente = this.prisma) {
    const resultado = await this.calcular(cliente, anioEscolarId, {}, false);
    const ordenUltimo = resultado.periodos.at(-1)?.orden ?? 0;
    const periodosPreviosAbiertos = resultado.periodos
      .filter((periodo) => periodo.orden < ordenUltimo && periodo.estado !== 'CERRADO')
      .map((periodo) => ({
        matriculaId: '',
        estudiante: '',
        grado: '',
        seccion: '',
        competencia: '',
        area: '',
        bloqueos: [`PERIODO_PREVIO_ABIERTO: periodo ${periodo.orden} debe estar cerrado.`],
      }));
    const competenciasBloqueadas = resultado.resultados
      .filter((item) => item.bloqueos.length)
      .map((item) => ({
        matriculaId: item.matriculaId,
        estudiante: item.estudiante,
        grado: item.grado,
        seccion: item.seccion,
        competencia: item.competencia,
        area: item.area,
        bloqueos: item.bloqueos,
      }));
    return [...periodosPreviosAbiertos, ...competenciasBloqueadas];
  }

  /** Guarda automáticamente el último nivel válido. Debe ejecutarse dentro de la transacción que
   * cierra el último periodo para que el cierre y sus resultados anuales sean atómicos. */
  async consolidarAutomaticamente(
    tx: Prisma.TransactionClient,
    anioEscolarId: string,
    usuarioId: string,
  ) {
    await tx.$queryRaw`SELECT id FROM periodo_academico WHERE anio_escolar_id = ${anioEscolarId}::uuid ORDER BY orden FOR UPDATE`;
    const resultado = await this.calcular(tx, anioEscolarId, {}, true);
    const bloqueos = resultado.resultados.filter((item) => item.bloqueos.length);
    if (bloqueos.length) {
      throw new ConflictException({
        message: 'No se puede cerrar el año: hay competencias sin resultado anual válido.',
        codigo: 'CIERRE_ANUAL_BLOQUEADO',
        bloqueos,
      });
    }

    let creadas = 0;
    let actualizadas = 0;
    let exoneradas = 0;
    const competenciasIds = [
      ...new Set(resultado.resultados.map((item) => item.competenciaId).filter(Boolean)),
    ];
    const matriculasIds = [...new Set(resultado.resultados.map((item) => item.matriculaId))];
    const niveles = await tx.nivel_logro.findMany({
      where: { nombre: { in: ['AD', 'A', 'B', 'C'] } },
      select: { id: true, nombre: true, valor_ordinal: true },
    });
    const nivelesPorNombre = new Map(niveles.map((nivel) => [nivel.nombre, nivel]));
    const notasAnuales = await tx.nota_competencia_anual.findMany({
      where: {
        matricula_id: { in: matriculasIds },
        competencia_id: { in: competenciasIds },
      },
      select: {
        id: true,
        matricula_id: true,
        competencia_id: true,
        valor_ordinal_final: true,
        nivel_logro: { select: { nombre: true } },
      },
    });
    const notasAnualesPorClave = new Map(
      notasAnuales.map((nota) => [`${nota.matricula_id}|${nota.competencia_id}`, nota]),
    );
    for (const item of resultado.resultados) {
      const clave = {
        matricula_id_competencia_id: {
          matricula_id: item.matriculaId,
          competencia_id: item.competenciaId,
        },
      };
      if (item.estado === 'EXONERADA_ANUAL') {
        const eliminada = await tx.nota_competencia_anual.deleteMany({
          where: { matricula_id: item.matriculaId, competencia_id: item.competenciaId },
        });
        if (eliminada.count) {
          exoneradas += 1;
        }
        continue;
      }
      const nivelNombre = item.nivelRecomendado;
      const nivel = nivelNombre ? nivelesPorNombre.get(nivelNombre) : null;
      if (!nivel || !['AD', 'A', 'B', 'C'].includes(nivel.nombre)) {
        throw new ConflictException('La escala anual debe contener AD, A, B y C.');
      }
      const existente = notasAnualesPorClave.get(`${item.matriculaId}|${item.competenciaId}`);
      const notaAnual = await tx.nota_competencia_anual.upsert({
        where: clave,
        create: {
          matricula_id: item.matriculaId,
          competencia_id: item.competenciaId,
          nivel_logro_id: nivel.id,
          valor_ordinal_final: nivel.valor_ordinal,
        },
        update: {
          nivel_logro_id: nivel.id,
          valor_ordinal_final: nivel.valor_ordinal,
        },
        select: { id: true },
      });
      await tx.log_auditoria.create({
        data: {
          cuenta_usuario_id: usuarioId,
          accion: 'CONSOLIDAR_NOTA_ANUAL',
          entidad_afectada: 'nota_competencia_anual',
          entidad_id: notaAnual.id,
          datos_antes: existente
            ? {
                nivelLogro: existente.nivel_logro.nombre,
                valorOrdinal: Number(existente.valor_ordinal_final),
              }
            : Prisma.DbNull,
          datos_despues: {
            nivelLogro: nivel.nombre,
            valorOrdinal: nivel.valor_ordinal,
            matriculaId: item.matriculaId,
            competenciaId: item.competenciaId,
            periodoOrigen: item.periodoOrigen,
          },
          resultado: 'EXITO',
        },
      });
      if (existente) {
        actualizadas += 1;
      } else {
        creadas += 1;
      }
    }
    return {
      estado: 'CONSOLIDADA',
      totalCompetencias: resultado.resultados.length,
      creadas,
      actualizadas,
      exoneradas,
    };
  }

  private async calcular(
    cliente: Cliente,
    anioEscolarId: string,
    filtros: Filtros,
    exigirUltimoCerrado: boolean,
  ) {
    const anio = await cliente.anio_escolar.findUnique({
      where: { id: anioEscolarId },
      select: {
        id: true,
        anio: true,
        fecha_inicio: true,
        fecha_fin: true,
        periodo_academico: {
          orderBy: { orden: 'asc' },
          select: { id: true, orden: true, estado: true },
        },
      },
    });
    if (!anio) {
      throw new NotFoundException('Año escolar no encontrado');
    }
    if (!anio.periodo_academico.length) {
      throw new BadRequestException('El año escolar no tiene periodos académicos configurados.');
    }

    const ultimoPeriodo = anio.periodo_academico[anio.periodo_academico.length - 1]!;
    const ultimoPeriodoCerrado = ultimoPeriodo.estado === 'CERRADO';
    if (
      exigirUltimoCerrado &&
      anio.periodo_academico.some((periodo) => periodo.estado !== 'CERRADO')
    ) {
      throw new ConflictException(
        'Todos los periodos académicos deben estar cerrados antes de consolidar las notas anuales.',
      );
    }

    if (filtros.seccionGradoAnioId) {
      const seccion = await cliente.seccion_grado_anio.findFirst({
        where: { id: filtros.seccionGradoAnioId, anio_escolar_id: anioEscolarId },
        select: { id: true },
      });
      if (!seccion) {
        throw new NotFoundException('La sección no pertenece al año escolar consultado.');
      }
    }
    if (filtros.matriculaId) {
      const pertenece = await cliente.matricula.findFirst({
        where: {
          id: filtros.matriculaId,
          anio_escolar_id: anioEscolarId,
          estado: 'CONFIRMADA',
          ...(filtros.seccionGradoAnioId
            ? { seccion_grado_anio_id: filtros.seccionGradoAnioId }
            : {}),
        },
        select: { id: true },
      });
      if (!pertenece) {
        throw new NotFoundException('La matrícula no pertenece al año escolar consultado.');
      }
    }

    const matriculas = await cliente.matricula.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        estado: 'CONFIRMADA',
        ...(filtros.matriculaId ? { id: filtros.matriculaId } : {}),
        ...(filtros.seccionGradoAnioId
          ? { seccion_grado_anio_id: filtros.seccionGradoAnioId }
          : {}),
      },
      select: {
        id: true,
        estudiante: {
          select: {
            codigo_estudiante: true,
            persona: {
              select: { nombres: true, apellido_paterno: true, apellido_materno: true },
            },
          },
        },
        seccion_grado_anio: {
          select: {
            id: true,
            nombre: true,
            grado_id: true,
            grado: { select: { nombre: true } },
          },
        },
      },
    });
    if (!matriculas.length) {
      throw new BadRequestException(
        'El año escolar no tiene matrículas confirmadas para consolidar.',
      );
    }

    const gradoIds = [
      ...new Set(
        matriculas.flatMap((matricula) =>
          matricula.seccion_grado_anio ? [matricula.seccion_grado_anio.grado_id] : [],
        ),
      ),
    ];
    const seccionIds = [
      ...new Set(
        matriculas.flatMap((matricula) =>
          matricula.seccion_grado_anio ? [matricula.seccion_grado_anio.id] : [],
        ),
      ),
    ];
    const componentesAsignados = seccionIds.length
      ? await cliente.asignacion_curso.findMany({
          where: {
            horario: { seccion_grado_anio_id: { in: seccionIds } },
            docente_componente: {
              componente_curricular: {
                anio_inicio: { lte: anio.anio },
                OR: [{ anio_fin: null }, { anio_fin: { gte: anio.anio } }],
                fecha_eliminacion: null,
              },
            },
          },
          select: {
            componente_curricular_id: true,
            horario: { select: { seccion_grado_anio_id: true } },
          },
        })
      : [];
    const componentesAsignadosPorSeccion = new Map<string, Set<string>>();
    for (const asignacion of componentesAsignados) {
      const componentes =
        componentesAsignadosPorSeccion.get(asignacion.horario.seccion_grado_anio_id) ??
        new Set<string>();
      componentes.add(asignacion.componente_curricular_id);
      componentesAsignadosPorSeccion.set(asignacion.horario.seccion_grado_anio_id, componentes);
    }
    const componentesAsignadosIds = [
      ...new Set(componentesAsignados.map((item) => item.componente_curricular_id)),
    ];
    const curriculares = gradoIds.length
      ? await cliente.componente_grado_competencia.findMany({
          where: {
            grado_id: { in: gradoIds },
            ...(componentesAsignadosIds.length
              ? { componente_curricular_id: { in: componentesAsignadosIds } }
              : { componente_curricular_id: { in: ['00000000-0000-0000-0000-000000000000'] } }),
            competencia: { fecha_eliminacion: null },
            componente_grado: {
              is: {
                componente_curricular: {
                  is: {
                    anio_inicio: { lte: anio.anio },
                    OR: [{ anio_fin: null }, { anio_fin: { gte: anio.anio } }],
                    fecha_eliminacion: null,
                  },
                },
              },
            },
          },
          select: {
            grado_id: true,
            componente_curricular_id: true,
            competencia: {
              select: {
                id: true,
                nombre: true,
                area_curricular_id: true,
                area_curricular: { select: { nombre: true } },
              },
            },
          },
        })
      : [];

    const competenciasPorSeccion = new Map<
      string,
      Map<string, (typeof curriculares)[number]['competencia']>
    >();
    for (const seccion of matriculas
      .map((matricula) => matricula.seccion_grado_anio)
      .filter((item): item is NonNullable<typeof item> => item !== null)) {
      const componentesDeSeccion = componentesAsignadosPorSeccion.get(seccion.id) ?? new Set();
      const delGrado = competenciasUnicas(
        curriculares
          .filter(
            (item) =>
              item.grado_id === seccion.grado_id &&
              componentesDeSeccion.has(item.componente_curricular_id),
          )
          .map((item) => item.competencia),
      );
      competenciasPorSeccion.set(
        seccion.id,
        new Map(delGrado.map((competencia) => [competencia.id, competencia])),
      );
    }

    const competenciasIds = [...new Set(curriculares.map((item) => item.competencia.id))];
    const periodoIds = anio.periodo_academico.map((periodo) => periodo.id);
    const notas =
      matriculas.length && competenciasIds.length
        ? await cliente.nota_competencia_periodo.findMany({
            where: {
              matricula_id: { in: matriculas.map((matricula) => matricula.id) },
              competencia_id: { in: competenciasIds },
              periodo_academico_id: { in: periodoIds },
            },
            select: {
              matricula_id: true,
              competencia_id: true,
              periodo_academico_id: true,
              estado: true,
              nivel_logro: { select: { nombre: true, valor_ordinal: true } },
            },
          })
        : [];
    const ordenPorPeriodo = new Map(
      anio.periodo_academico.map((periodo) => [periodo.id, periodo.orden]),
    );
    const notasPorClave = new Map<string, NotaPeriodoAnual[]>();
    for (const nota of notas) {
      const clave = `${nota.matricula_id}|${nota.competencia_id}`;
      const registros = notasPorClave.get(clave) ?? [];
      registros.push({
        orden: ordenPorPeriodo.get(nota.periodo_academico_id) ?? 0,
        estado: nota.estado,
        nivel: nota.nivel_logro?.nombre ?? null,
        valorOrdinal: nota.nivel_logro?.valor_ordinal ?? null,
      });
      notasPorClave.set(clave, registros);
    }

    const exoneraciones = await cliente.exoneracion.findMany({
      where: {
        matricula_id: { in: matriculas.map((matricula) => matricula.id) },
        estado: 'AUTORIZADA',
        alcance: { in: ['AREA', 'COMPETENCIA'] },
        fecha_inicio: { lte: anio.fecha_inicio },
        OR: [{ fecha_fin: null }, { fecha_fin: { gte: anio.fecha_fin } }],
      },
      select: {
        matricula_id: true,
        area_curricular_id: true,
        alcance: true,
        competencia_id: true,
        fecha_inicio: true,
        fecha_fin: true,
      },
    });

    const resultados: Resultado[] = [];
    for (const matricula of matriculas) {
      const seccion = matricula.seccion_grado_anio;
      const estudiante =
        `${matricula.estudiante.persona.apellido_paterno} ${matricula.estudiante.persona.apellido_materno ?? ''}, ${matricula.estudiante.persona.nombres}`.trim();
      if (!seccion) {
        resultados.push({
          matriculaId: matricula.id,
          estudiante,
          codigoEstudiante: matricula.estudiante.codigo_estudiante,
          grado: '',
          seccion: '',
          competenciaId: '',
          competencia: '',
          area: '',
          estado: 'BLOQUEADA',
          nivelRecomendado: null,
          nivelPersistido: null,
          registradoPor: null,
          valorOrdinal: null,
          periodoOrigen: null,
          notasPeriodos: [],
          advertencias: [],
          bloqueos: ['MATRICULA_SIN_SECCION'],
        });
        continue;
      }

      const competenciasDeGrado = [...(competenciasPorSeccion.get(seccion.id)?.values() ?? [])];
      if (!competenciasDeGrado.length) {
        resultados.push({
          matriculaId: matricula.id,
          estudiante,
          codigoEstudiante: matricula.estudiante.codigo_estudiante,
          grado: seccion.grado.nombre,
          seccion: seccion.nombre,
          competenciaId: '',
          competencia: '',
          area: '',
          estado: 'BLOQUEADA',
          nivelRecomendado: null,
          nivelPersistido: null,
          registradoPor: null,
          valorOrdinal: null,
          periodoOrigen: null,
          notasPeriodos: [],
          advertencias: [],
          bloqueos: ['SIN_COMPETENCIAS_EXIGIBLES_CONFIGURADAS'],
        });
        continue;
      }

      for (const competencia of competenciasDeGrado) {
        const clave = `${matricula.id}|${competencia.id}`;
        const registros = notasPorClave.get(clave) ?? [];
        const registrosPorPeriodo = new Map(
          registros.map((registro) => [registro.orden, registro]),
        );
        const historialCompleto: NotaPeriodoAnual[] = anio.periodo_academico.map(
          (periodo) =>
            registrosPorPeriodo.get(periodo.orden) ?? {
              orden: periodo.orden,
              estado: 'SIN_REGISTRO',
              nivel: null,
              valorOrdinal: null,
            },
        );
        const notasPeriodos = anio.periodo_academico.map((periodo) => {
          const nota = registros.find((registro) => registro.orden === periodo.orden);
          return {
            orden: periodo.orden,
            estado: nota?.estado ?? 'SIN_REGISTRO',
            nivelLogro: nota?.nivel ?? null,
          };
        });
        const exonerada = exoneraciones.some(
          (exoneracion) =>
            exoneracion.matricula_id === matricula.id &&
            exoneracionCubreAnio(
              {
                estado: 'AUTORIZADA',
                alcance: exoneracion.alcance,
                areaCurricularId: exoneracion.area_curricular_id,
                competenciaId: exoneracion.competencia_id,
                fechaInicio: exoneracion.fecha_inicio.toISOString(),
                fechaFin: exoneracion.fecha_fin?.toISOString() ?? null,
              },
              { id: competencia.id, areaCurricularId: competencia.area_curricular_id },
              {
                fechaInicio: anio.fecha_inicio.toISOString(),
                fechaFin: anio.fecha_fin.toISOString(),
              },
            ),
        );
        const base = {
          matriculaId: matricula.id,
          estudiante,
          codigoEstudiante: matricula.estudiante.codigo_estudiante,
          grado: seccion.grado.nombre,
          seccion: seccion.nombre,
          competenciaId: competencia.id,
          competencia: competencia.nombre,
          area: competencia.area_curricular.nombre,
        };

        if (exonerada) {
          resultados.push({
            ...base,
            estado: 'EXONERADA_ANUAL',
            nivelRecomendado: null,
            nivelPersistido: null,
            registradoPor: null,
            valorOrdinal: null,
            periodoOrigen: null,
            notasPeriodos,
            advertencias: ['Exoneración autorizada que cubre el año escolar completo.'],
            bloqueos: [],
          });
          continue;
        }

        const seleccion = seleccionarNivelAnual(
          historialCompleto,
          anio.periodo_academico.map((periodo) => periodo.orden),
        );
        const bloqueos: string[] = [];
        if ('bloqueo' in seleccion) {
          bloqueos.push(`${seleccion.bloqueo}: periodo ${seleccion.periodo}`);
        }
        if (!coberturaAnualSuficiente(registros)) {
          bloqueos.push(
            'COBERTURA_ANUAL_INSUFICIENTE: la competencia debe tener nivel válido en más de un periodo.',
          );
        }
        resultados.push({
          ...base,
          estado: bloqueos.length ? 'BLOQUEADA' : 'CONSOLIDABLE',
          nivelRecomendado: 'nivel' in seleccion ? seleccion.nivel : null,
          nivelPersistido: null,
          registradoPor: null,
          valorOrdinal: 'valorOrdinal' in seleccion ? seleccion.valorOrdinal : null,
          periodoOrigen: 'periodoOrigen' in seleccion ? seleccion.periodoOrigen : null,
          notasPeriodos,
          advertencias: [],
          bloqueos,
        });
      }
    }

    return {
      anioEscolarId,
      anio: anio.anio,
      estado: ultimoPeriodoCerrado ? 'LISTA' : 'PROYECCION',
      periodos: anio.periodo_academico.map(({ orden, estado }) => ({ orden, estado })),
      advertencias: ultimoPeriodoCerrado
        ? []
        : ['PROYECCION: el último periodo académico todavía no está cerrado.'],
      resumen: {
        total: resultados.length,
        consolidables: resultados.filter((item) => item.estado === 'CONSOLIDABLE').length,
        exoneradas: resultados.filter((item) => item.estado === 'EXONERADA_ANUAL').length,
        bloqueadas: resultados.filter((item) => item.estado === 'BLOQUEADA').length,
      },
      resultados,
    };
  }
}
