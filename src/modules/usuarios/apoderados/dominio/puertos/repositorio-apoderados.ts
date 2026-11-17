import type { parentesco } from '@prisma/client';
import type { CambiosPersona } from '../../../personas/dominio/reglas/cambios-persona.js';
import type { ApoderadoEntity } from '../apoderado.entity.js';
import type { FiltroApoderado } from '../apoderado.types.js';

/** Vínculo con un estudiante que se crea o se actualiza al editar a un apoderado. */
export interface VinculoAEscribir {
  estudianteId: string;
  parentesco?: parentesco;
  esPrincipal?: boolean;
}

/**
 * @description Puerto de lectura y escritura de apoderados: el servicio decide las reglas y el repositorio habla con
 * la base de datos.
 */
export abstract class RepositorioApoderados {
  /** Lista los apoderados según el filtro; por defecto, los no eliminados, ordenados por apellidos y nombres. */
  abstract listar(filtro?: FiltroApoderado): Promise<ApoderadoEntity[]>;

  /** El apoderado con su persona, el estado de su cuenta y sus estudiantes; `null` si no existe o está eliminado. */
  abstract obtener(id: string): Promise<ApoderadoEntity | null>;

  /** Si alguna persona ya tiene ese DNI. */
  abstract dniEnUso(dni: string): Promise<boolean>;

  /** Si el estudiante existe y no está eliminado. */
  abstract estudianteVigenteExiste(estudianteId: string): Promise<boolean>;

  /**
   * Escribe en una sola transacción los cambios de la persona y, si viene, el vínculo con un estudiante (que por
   * defecto es de tutor legal y principal).
   */
  abstract guardarCambios(
    apoderadoId: string,
    personaId: string,
    cambios: CambiosPersona,
    vinculo?: VinculoAEscribir,
  ): Promise<void>;
}
