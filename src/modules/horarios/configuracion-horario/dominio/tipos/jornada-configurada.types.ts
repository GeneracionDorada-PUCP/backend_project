import type { RecesoHorario } from './configuracion-horario.types.js';

export type EstadoAnioEscolar = 'POR_ABRIR' | 'ACTIVO' | 'CERRADO';

/** Por qué la jornada de un año ya no se puede modificar. */
export type MotivoBloqueoJornada = 'ANIO_CERRADO' | 'CLASES_INICIADAS';

/** Datos del año escolar con los que se decide si su jornada admite cambios. */
export interface AnioConfigurable {
  estado: EstadoAnioEscolar;
  /** Fecha de inicio de clases, `AAAA-MM-DD`. */
  fechaInicio: string;
}

export interface FranjaGuardada {
  id: string;
  orden: number;
  horaInicio: string;
  horaFin: string;
}

/** Jornada tal como está guardada, junto con los datos del año necesarios para decidir si es editable. */
export interface JornadaGuardada {
  anio: number;
  estadoAnio: EstadoAnioEscolar;
  fechaInicioClases: string;
  horaInicio: string;
  duracionHoraMin: number;
  cantidadHoras: number;
  recesos: RecesoHorario[];
  franjas: FranjaGuardada[];
  /** Cantidad de horarios de secciones que ya usan esta jornada. */
  horariosArmados: number;
}

/** Jornada que se entrega a quien la consulta, con las franjas generadas y si admite cambios. */
export interface JornadaConfigurada {
  anioEscolarId: string;
  anio: number;
  horaInicio: string;
  duracionHoraMin: number;
  cantidadHoras: number;
  recesos: RecesoHorario[];
  franjas: FranjaGuardada[];
  horaFin: string;
  editable: boolean;
  motivoBloqueo: MotivoBloqueoJornada | null;
  fechaInicioClases: string;
  horariosArmados: number;
}
