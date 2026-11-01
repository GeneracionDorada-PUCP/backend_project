import { Injectable } from '@nestjs/common';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import type {
  ConsultaCompetenciasExigibles,
  ProveedorCompetenciasExigibles,
} from '../dominio/puertos-finalizacion.js';

/**
 * Adaptador del contrato PV-04 (A1): delega en CompetenciasExigiblesService, que obtiene las
 * competencias de la oferta del componente para el grado de la asignación. No replica la regla.
 *
 * @author Sergio Ingunza (A4)
 * @since 2026-10-31
 */
@Injectable()
export class ProveedorCompetenciasExigiblesPv04 implements ProveedorCompetenciasExigibles {
  constructor(private readonly competenciasExigibles: CompetenciasExigiblesService) {}

  async consultar(asignacionCursoId: string): Promise<ConsultaCompetenciasExigibles> {
    const respuesta = await this.competenciasExigibles.consultar(asignacionCursoId);
    return {
      estadoConfiguracion: respuesta.estadoConfiguracion,
      esEvaluable: respuesta.esEvaluable,
      competencias: respuesta.competencias.map((competencia) => ({
        id: competencia.id,
        nombre: competencia.nombre,
      })),
      observaciones: respuesta.observaciones,
    };
  }
}
