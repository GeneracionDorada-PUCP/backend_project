import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  CoberturaHojas,
  CompetenciaExigible,
  ValidadorCoberturaHojas,
} from '../dominio/puertos-finalizacion.js';
import { CoberturaEntregablesService } from '../../entregables/aplicacion/cobertura-entregables.service.js';

/**
 * Adaptador para validar la cobertura de hojas por competencia (consumiendo el contrato de A2).
 * Delega en CoberturaEntregablesService para reutilizar el cálculo oficial de hojas, herencia
 * y fechas verificables de evaluación dentro de la transacción de finalización.
 *
 * @author Sergio Ingunza (A4) / Claudia Fernanda Chauca Polanco (A2)
 * @since 2026-10-31
 */
@Injectable()
export class ValidadorCoberturaHojasPrisma implements ValidadorCoberturaHojas {
  constructor(private readonly coberturaService: CoberturaEntregablesService) {}

  async validarCobertura(
    tx: Prisma.TransactionClient,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    competencias: CompetenciaExigible[],
  ): Promise<CoberturaHojas> {
    const resultado = await this.coberturaService.consultarCobertura(
      {
        asignacionCursoId,
        periodoAcademicoId,
        competenciasExigibles: competencias,
      },
      tx,
    );

    return {
      hojas: resultado.hojas.map((hoja) => ({
        id: hoja.id,
        titulo: hoja.titulo,
        estado: hoja.estado,
        competenciaId: hoja.competenciaId,
        competencia: hoja.competencia,
        fechaEvaluacion: hoja.fechaEvaluacion,
        tieneFechaVerificable: hoja.tieneFechaVerificable,
      })),
      competenciasSinHojas: resultado.competenciasFaltantes,
    };
  }
}
