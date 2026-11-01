import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ConsolidacionNotasService } from '../../consolidacion-notas/aplicacion/consolidacion-notas.service.js';
import type {
  ContextoResultados,
  ProveedorResultadosCompetencia,
  ResultadosOficiales,
} from '../dominio/puertos-finalizacion.js';

/**
 * Adaptador del contrato de A3: A4 consume los resultados oficiales de ConsolidacionNotasService
 * (estados CALIFICADO, PENDIENTE, EXONERADO_SIN_NOTA y NO_VERIFICABLE, con las exoneraciones de
 * PV-05 en sus alcances AREA, COMPETENCIA y ENTREGABLE) y no recalcula notas ni exoneraciones.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-11-01
 */
@Injectable()
export class ProveedorResultadosCompetenciaA3 implements ProveedorResultadosCompetencia {
  constructor(private readonly consolidacion: ConsolidacionNotasService) {}

  async consultarResultados(
    tx: Prisma.TransactionClient,
    contexto: ContextoResultados,
  ): Promise<ResultadosOficiales> {
    const oficial = await this.consolidacion.consultarResultadosOficiales(
      tx,
      contexto.asignacionCursoId,
      contexto.periodoAcademicoId,
    );
    return {
      resultados: oficial.resultados.map((resultado) => ({
        matriculaId: resultado.matriculaId,
        estudiante: resultado.estudiante,
        competenciaId: resultado.competenciaId,
        competencia: resultado.competencia,
        estado: resultado.estado,
        hojasPendientes: resultado.hojasPendientes,
        hojasNoVerificables: resultado.hojasNoVerificables,
      })),
      registrarComoOficiales: async () => {
        await this.consolidacion.persistirResultadosOficiales(tx, oficial);
      },
    };
  }
}
