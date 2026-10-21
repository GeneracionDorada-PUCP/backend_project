/** Pausa que ocurre después de una hora pedagógica de la jornada. */
export interface RecesoHorario {
  despuesDeHora: number;
  duracionMin: number;
}

/** Hora pedagógica calculada a partir de los parámetros de la jornada. */
export interface FranjaGenerada {
  orden: number;
  horaInicio: string;
  horaFin: string;
  horaInicioMinutos: number;
  horaFinMinutos: number;
}

/** Datos con los que se define la jornada escolar de un año. */
export interface ParametrosHorario {
  horaInicio: string;
  duracionHoraMin: number;
  cantidadHoras: number;
  recesos: RecesoHorario[];
}
