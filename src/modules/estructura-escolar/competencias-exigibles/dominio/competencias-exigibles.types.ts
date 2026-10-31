export type EstadoConfiguracionCompetencias =
  | 'CONFIGURADA'
  | 'NO_EVALUABLE'
  | 'INCOMPLETA';

export interface DatosRegistroCompetenciaExigible {
  componenteCurricularId: string;
  gradoId: string;
  competenciaId: string;
  cicloAplicable: string;
}

export interface CompetenciaExigibleRespuesta {
  id: string;
  nombre: string;
  descripcion: string | null;
  ciclo: string;
  cicloAplicable: string;
  areaCurricularId: string;
}

export interface CompetenciasExigiblesRespuesta {
  asignacionCursoId: string;
  anioEscolarId: string;
  gradoId: string;
  componenteCurricularId: string;
  areaCurricularId: string | null;
  esEvaluable: boolean;
  estadoConfiguracion: EstadoConfiguracionCompetencias;
  competencias: CompetenciaExigibleRespuesta[];
  observaciones: string[];
}
