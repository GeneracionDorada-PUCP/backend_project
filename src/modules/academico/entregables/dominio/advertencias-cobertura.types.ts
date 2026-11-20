export interface AdvertenciaCoberturaCompetencia {
  competenciaId: string;
  competenciaNombre: string;
  estudiantesAfectados: number;
  totalEstudiantes: number;
  periodosConResultadoMinimo: number;
  periodosFaltantes: number;
  mensaje: string;
}

export interface AdvertenciasCoberturaMinimaRespuesta {
  aplica: boolean;
  periodoOrden: number;
  totalPeriodos: number;
  advertencias: AdvertenciaCoberturaCompetencia[];
}
