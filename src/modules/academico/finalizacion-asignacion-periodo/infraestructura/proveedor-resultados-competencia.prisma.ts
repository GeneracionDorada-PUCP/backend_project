import { Injectable, NotFoundException } from '@nestjs/common';
import { estado_matricula, estado_resultado_competencia, type Prisma } from '@prisma/client';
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
 * Adaptador de A3 para PV-02.
 *
 * A4 no vuelve a calcular notas ni exoneraciones: consume exclusivamente los estados oficiales
 * persistidos por ConsolidacionNotasService en nota_competencia_periodo. A2 sigue siendo la
 * fuente de las hojas y de la cobertura por competencia.
 */
@Injectable()
export class ProveedorResultadosCompetenciaPrisma implements ProveedorResultadosCompetencia {
  async consultarResultados(
    tx: Prisma.TransactionClient,
    contexto: ContextoResultados,
    hojas: HojaEvaluable[],
  ): Promise<ResultadoEstudianteCompetencia[]> {
    const asignacion = await tx.asignacion_curso.findUnique({
      where: { id: contexto.asignacionCursoId },
      select: { horario: { select: { seccion_grado_anio_id: true } } },
    });
    if (!asignacion) throw new NotFoundException('Asignación de curso no encontrada');

    const matriculas = await tx.matricula.findMany({
      where: {
        seccion_grado_anio_id: asignacion.horario.seccion_grado_anio_id,
        estado: estado_matricula.CONFIRMADA,
      },
      select: {
        id: true,
        estudiante: {
          select: {
            persona: { select: { nombres: true, apellido_paterno: true, apellido_materno: true } },
          },
        },
      },
    });
    const estudiantes: MatriculaConfirmada[] = matriculas
      .map((fila) => {
        const persona = fila.estudiante.persona;
        const apellidos = [persona.apellido_paterno, persona.apellido_materno]
          .filter(Boolean)
          .join(' ');
        return { id: fila.id, estudiante: `${apellidos}, ${persona.nombres}` };
      })
      .sort((a, b) => a.estudiante.localeCompare(b.estudiante));

    if (!estudiantes.length || !hojas.length) return [];

    const hojasPorCompetencia = new Map<string, HojaEvaluable[]>();
    for (const hoja of hojas) {
      const lista = hojasPorCompetencia.get(hoja.competenciaId) ?? [];
      lista.push(hoja);
      hojasPorCompetencia.set(hoja.competenciaId, lista);
    }
    const competenciaIds = [...hojasPorCompetencia.keys()];
    const oficiales = await tx.nota_competencia_periodo.findMany({
      where: {
        periodo_academico_id: contexto.periodoAcademicoId,
        matricula_id: { in: estudiantes.map((matricula) => matricula.id) },
        competencia_id: { in: competenciaIds },
      },
      select: {
        matricula_id: true,
        competencia_id: true,
        estado: true,
        competencia: { select: { nombre: true } },
      },
    });
    const porClave = new Map(
      oficiales.map((fila) => [`${fila.matricula_id}:${fila.competencia_id}`, fila]),
    );

    const resultados: ResultadoEstudianteCompetencia[] = [];
    for (const estudiante of estudiantes) {
      for (const [competenciaId, hojasCompetencia] of hojasPorCompetencia) {
        const oficial = porClave.get(`${estudiante.id}:${competenciaId}`);
        const nombre = oficial?.competencia.nombre ?? hojasCompetencia[0]!.competencia;
        const estado = oficial?.estado ?? estado_resultado_competencia.PENDIENTE;
        resultados.push({
          matriculaId: estudiante.id,
          estudiante: estudiante.estudiante,
          competenciaId,
          competencia: nombre,
          estado,
          hojasPendientes:
            estado === estado_resultado_competencia.PENDIENTE
              ? hojasCompetencia.map(({ id, titulo, estado: estadoHoja }) => ({
                  id,
                  titulo,
                  estado: estadoHoja,
                }))
              : [],
          hojasNoVerificables:
            estado === estado_resultado_competencia.NO_VERIFICABLE
              ? hojasCompetencia.map(({ id, titulo }) => ({
                  id,
                  titulo,
                  motivo: 'El resultado oficial de A3 está marcado como NO_VERIFICABLE',
                }))
              : [],
        });
      }
    }
    return resultados;
  }
}
