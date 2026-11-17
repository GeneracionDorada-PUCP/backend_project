import type {
  ApoderadoCreado,
  ApoderadoDelEstudiante,
  ApoderadoEncontrado,
  DatosEstudianteNuevo,
  EstudianteCreado,
  EstudianteDelApoderado,
  EstudianteEncontrado,
  ResultadoReemplazoEstudiantes,
  ResultadoVinculacion,
  VinculoConApoderado,
  VinculoConEstudiante,
} from '../tipos/vinculos.types.js';

/**
 * @description Puerto de los vínculos entre estudiantes y apoderados que se crean desde «Registrar
 * persona»: búsquedas de lo que ya existe, comprobaciones previas y las dos escrituras atómicas.
 */
export abstract class RepositorioVinculos {
  /** Apoderados vigentes por DNI, nombres o apellidos; hasta 8, con su cantidad de estudiantes. */
  abstract buscarApoderados(criterio: string): Promise<ApoderadoEncontrado[]>;

  /** Estudiantes vigentes por DNI, nombres o apellidos; hasta 8, con su grado actual y apoderado principal. */
  abstract buscarEstudiantes(criterio: string): Promise<EstudianteEncontrado[]>;

  /** Indica si todos los apoderados indicados existen y no están dados de baja. */
  abstract apoderadosVigentesExisten(ids: readonly string[]): Promise<boolean>;

  /** Indica si todos los estudiantes indicados existen y no están dados de baja. */
  abstract estudiantesVigentesExisten(ids: readonly string[]): Promise<boolean>;

  /** De los DNI indicados, los que ya pertenecen a una persona no eliminada. */
  abstract dnisEnUso(dnis: readonly string[]): Promise<string[]>;

  /**
   * De los correos indicados, los que ya son el correo de acceso de una cuenta (en cualquier estado) o el
   * correo de una persona no eliminada: un correo pertenece a una sola persona.
   */
  abstract correosEnUso(correos: readonly string[]): Promise<string[]>;

  /**
   * Crea en una sola transacción la persona y el estudiante (código `EST-{dni}`, sin cuenta ni
   * matrícula), las personas y perfiles de los apoderados nuevos y todos los vínculos.
   */
  abstract crearEstudianteConApoderados(datos: DatosEstudianteNuevo): Promise<EstudianteCreado>;

  /**
   * Crea los estudiantes nuevos y enlaza los existentes al apoderado de la persona, en una sola
   * transacción. Si un existente se enlaza como principal, el principal anterior pasa a no principal.
   */
  abstract vincularEstudiantes(
    personaIdApoderado: string,
    vinculos: readonly VinculoConEstudiante[],
  ): Promise<ResultadoVinculacion>;

  /** Apoderados vigentes de un estudiante, el principal primero; null si el estudiante no existe o está dado de baja. */
  abstract obtenerApoderadosDeEstudiante(
    estudianteId: string,
  ): Promise<ApoderadoDelEstudiante[] | null>;

  /** Estudiantes vigentes de un apoderado; null si el apoderado no existe o está dado de baja. */
  abstract obtenerEstudiantesDeApoderado(
    apoderadoId: string,
  ): Promise<EstudianteDelApoderado[] | null>;

  /**
   * Reemplaza en una sola transacción el conjunto de apoderados de un estudiante: quita los que ya no están,
   * actualiza parentesco y principal de los que siguen y enlaza los demás, creando a los apoderados nuevos.
   * Las reglas de mínimo y de principal ya se comprobaron antes. Devuelve los apoderados creados.
   */
  abstract reemplazarApoderadosDeEstudiante(
    estudianteId: string,
    vinculos: readonly VinculoConApoderado[],
  ): Promise<ApoderadoCreado[]>;

  /**
   * Reemplaza en una sola transacción el conjunto de estudiantes de un apoderado: quita los que ya no están,
   * cambia el parentesco de los que siguen, y crea o enlaza los demás. Si un estudiante pasa a tener a este
   * apoderado como principal, el principal anterior pasa a no principal.
   */
  abstract reemplazarEstudiantesDeApoderado(
    apoderadoId: string,
    vinculos: readonly VinculoConEstudiante[],
  ): Promise<ResultadoReemplazoEstudiantes>;
}
