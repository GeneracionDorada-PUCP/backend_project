import type {
  ApoderadoEncontrado,
  DatosEstudianteNuevo,
  EstudianteCreado,
  EstudianteEncontrado,
  ResultadoVinculacion,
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
}
