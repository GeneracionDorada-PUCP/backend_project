import { Injectable, NotFoundException } from '@nestjs/common';
import { estado_exoneracion, estado_matricula, type Prisma } from '@prisma/client';
import { ExoneracionesService } from '../../exoneraciones/aplicacion/exoneraciones.service.js';
import {
  clasificarResultadoEstudiante,
  type EvidenciaRegistrada,
  type HojaDelEstudiante,
} from '../dominio/validacion-finalizacion.js';
import type {
  ContextoResultados,
  HojaEvaluable,
  ProveedorResultadosCompetencia,
  ResultadoEstudianteCompetencia,
} from '../dominio/puertos-finalizacion.js';

interface MatriculaConfirmada {
  id: string;
  estudiante: string;
}

/**
 * Resultado de cada estudiante por competencia para validar la finalización (contrato de A3).
 *
 * Mientras el motor de consolidación de A3 (ConsolidacionNotasService, rama
 * feat/pv01-consolidacion-notas) no esté en develop, este adaptador determina solo el ESTADO
 * de completitud con las mismas reglas que A3: no calcula promedios ni niveles de logro ni
 * escribe resultados oficiales. Las exoneraciones se consultan a PV-05 (ExoneracionesService).
 * Al integrar A3 basta con enlazar PROVEEDOR_RESULTADOS_COMPETENCIA a un adaptador que lea su
 * vista previa; el servicio de finalización no cambia.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-10-31
 */
@Injectable()
export class ProveedorResultadosCompetenciaPrisma implements ProveedorResultadosCompetencia {
  constructor(private readonly exoneraciones: ExoneracionesService) {}

  async consultarResultados(
    tx: Prisma.TransactionClient,
    contexto: ContextoResultados,
    hojas: HojaEvaluable[],
  ): Promise<ResultadoEstudianteCompetencia[]> {
    const asignacion = await tx.asignacion_curso.findUnique({
      where: { id: contexto.asignacionCursoId },
      select: {
        horario: { select: { seccion_grado_anio_id: true } },
        docente_componente: {
          select: { componente_curricular: { select: { area_curricular_id: true } } },
        },
      },
    });
    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }

    const matriculas = await this.matriculasConfirmadas(
      tx,
      asignacion.horario.seccion_grado_anio_id,
    );
    if (!matriculas.length || !hojas.length) {
      // Sin estudiantes o sin hojas no hay notas que exigir; la falta de hojas la reporta A2.
      return [];
    }

    const evidencias = await this.evidenciasPorClave(tx, matriculas, hojas);
    const conExoneracion = await this.matriculasConExoneracion(
      tx,
      matriculas,
      asignacion.docente_componente.componente_curricular.area_curricular_id,
    );

    const competencias = new Map<string, { id: string; nombre: string; hojas: HojaEvaluable[] }>();
    for (const hoja of hojas) {
      const grupo = competencias.get(hoja.competenciaId) ?? {
        id: hoja.competenciaId,
        nombre: hoja.competencia,
        hojas: [],
      };
      grupo.hojas.push(hoja);
      competencias.set(hoja.competenciaId, grupo);
    }

    const resultados: ResultadoEstudianteCompetencia[] = [];
    for (const matricula of matriculas) {
      for (const competencia of competencias.values()) {
        const hojasDelEstudiante: HojaDelEstudiante[] = [];
        for (const hoja of competencia.hojas) {
          const cobertura = conExoneracion.has(matricula.id)
            ? await this.exoneraciones.verificarCoberturaExoneracion(
                matricula.id,
                hoja.id,
                contexto.periodoAcademicoId,
              )
            : { resultado: 'NO_APLICA' as const, motivo: 'Sin exoneraciones autorizadas' };
          hojasDelEstudiante.push({
            hoja,
            evidencia: evidencias.get(`${matricula.id}:${hoja.id}`) ?? null,
            cobertura: cobertura.resultado,
            motivoCobertura: cobertura.motivo,
          });
        }
        const clasificacion = clasificarResultadoEstudiante(
          hojasDelEstudiante,
          contexto.tipoRegistro,
        );
        resultados.push({
          matriculaId: matricula.id,
          estudiante: matricula.estudiante,
          competenciaId: competencia.id,
          competencia: competencia.nombre,
          ...clasificacion,
        });
      }
    }
    return resultados;
  }

  private async matriculasConfirmadas(
    tx: Prisma.TransactionClient,
    seccionGradoAnioId: string,
  ): Promise<MatriculaConfirmada[]> {
    const filas = await tx.matricula.findMany({
      where: { seccion_grado_anio_id: seccionGradoAnioId, estado: estado_matricula.CONFIRMADA },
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

  private async evidenciasPorClave(
    tx: Prisma.TransactionClient,
    matriculas: MatriculaConfirmada[],
    hojas: HojaEvaluable[],
  ): Promise<Map<string, EvidenciaRegistrada>> {
    const filas = await tx.evidencia.findMany({
      where: {
        entregable_id: { in: hojas.map((hoja) => hoja.id) },
        matricula_id: { in: matriculas.map((matricula) => matricula.id) },
      },
      select: {
        matricula_id: true,
        entregable_id: true,
        estado: true,
        nota_original: true,
        nivel_logro_id: true,
      },
    });
    return new Map(
      filas.map((fila) => [
        `${fila.matricula_id}:${fila.entregable_id}`,
        {
          estado: fila.estado,
          notaOriginal: fila.nota_original,
          nivelLogroId: fila.nivel_logro_id,
        },
      ]),
    );
  }

  /**
   * Solo se consulta la cobertura de PV-05 para estudiantes con alguna autorización vigente en
   * el área; sin autorización el resultado es NO_APLICA y se evita una consulta por hoja.
   */
  private async matriculasConExoneracion(
    tx: Prisma.TransactionClient,
    matriculas: MatriculaConfirmada[],
    areaCurricularId: string | null,
  ): Promise<Set<string>> {
    if (!areaCurricularId) {
      return new Set();
    }
    const filas = await tx.exoneracion.findMany({
      where: {
        matricula_id: { in: matriculas.map((matricula) => matricula.id) },
        area_curricular_id: areaCurricularId,
        estado: estado_exoneracion.AUTORIZADA,
      },
      select: { matricula_id: true },
      distinct: ['matricula_id'],
    });
    return new Set(filas.map((fila) => fila.matricula_id));
  }
}
