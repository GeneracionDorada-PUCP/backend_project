/** Qué estudiantes tienen una matrícula vigente en el año escolar activo. */
export interface MatriculasVigentes {
  /** `false` cuando ningún año escolar está activo: entonces no hay estado que calcular. */
  hayAnioActivo: boolean;
  /** Identificadores de los estudiantes con una matrícula pendiente o confirmada en el año activo. */
  vigentes: ReadonlySet<string>;
}

/**
 * @description Puerto de lectura de las matrículas vigentes. Una matrícula anulada no cuenta.
 */
export abstract class ConsultaMatriculaVigente {
  /** Una sola lectura para todos los estudiantes pedidos, no una por estudiante. */
  abstract deEstudiantes(estudianteIds: readonly string[]): Promise<MatriculasVigentes>;
}
