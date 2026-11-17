import type { parentesco } from '@prisma/client';
import type { CambiosPersona } from '../../../personas/dominio/reglas/cambios-persona.js';
import type { EstudianteEntity } from '../estudiante.entity.js';
import type { FiltroEstudiante } from '../estudiante.types.js';

/** Vínculo con un apoderado que se crea o se actualiza al editar a un estudiante. */
export interface VinculoConApoderadoAEscribir {
  apoderadoId: string;
  parentesco?: parentesco;
  esPrincipal?: boolean;
}

/**
 * @description Puerto de lectura y escritura de estudiantes: el servicio decide las reglas y el repositorio habla con
 * la base de datos.
 */
export abstract class RepositorioEstudiantes {
  /** Lista los estudiantes según el filtro; por defecto, los no eliminados, ordenados por apellidos y nombres. */
  abstract listar(filtro?: FiltroEstudiante): Promise<EstudianteEntity[]>;

  /** El estudiante con su persona y sus apoderados; `null` si no existe o está eliminado. */
  abstract obtener(id: string): Promise<EstudianteEntity | null>;

  /** Si alguna persona ya tiene ese DNI. */
  abstract dniEnUso(dni: string): Promise<boolean>;

  /** Si algún estudiante ya tiene ese código. */
  abstract codigoEnUso(codigo: string): Promise<boolean>;

  /** Si existe un apoderado con ese identificador. */
  abstract apoderadoExiste(apoderadoId: string): Promise<boolean>;

  /**
   * Escribe en una sola transacción los cambios de la persona, el código del estudiante si viene y, si viene, el
   * vínculo con un apoderado (que por defecto es de tutor legal y principal).
   */
  abstract guardarCambios(
    estudianteId: string,
    personaId: string,
    cambios: CambiosPersona,
    codigoEstudiante?: string,
    vinculo?: VinculoConApoderadoAEscribir,
  ): Promise<void>;
}
