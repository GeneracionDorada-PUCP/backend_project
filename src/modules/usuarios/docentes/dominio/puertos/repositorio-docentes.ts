import type { CambiosPersona } from '../../../personas/dominio/reglas/cambios-persona.js';
import type { DocenteEntity } from '../docente.entity.js';

/** El docente leído de la base de datos y si fue dado de baja desde la gestión de roles. */
export interface DocenteLeido {
  docente: DocenteEntity;
  dadoDeBaja: boolean;
}

/** Lo que hace falta saber de un componente curricular para validar que se puede asignar. */
export interface ComponenteParaValidar {
  id: string;
  /** El área curricular del componente ya no está vigente. */
  areaNoVigente: boolean;
}

/** Cambios que se escriben al editar a un docente; solo vienen los campos enviados. */
export interface CambiosDocente {
  persona: CambiosPersona;
  codigoDocente?: string;
  fechaIngreso?: Date;
  activo?: boolean;
  /** Conjunto final de especialidades; `undefined` las deja como están. */
  componentesCurricularesIds?: string[];
}

/**
 * @description Puerto de lectura y escritura de docentes: el servicio decide las reglas y el repositorio habla con la
 * base de datos.
 */
export abstract class RepositorioDocentes {
  /** Docentes no dados de baja, opcionalmente solo activos o solo inactivos, ordenados por apellidos y nombres. */
  abstract listar(activo?: boolean): Promise<DocenteEntity[]>;

  /** El docente con su persona, su cuenta (estado y roles) y sus especialidades; `null` si no existe. */
  abstract obtener(id: string): Promise<DocenteLeido | null>;

  /** Si algún docente ya tiene ese código. */
  abstract codigoEnUso(codigo: string): Promise<boolean>;

  /** Si alguna persona ya tiene ese DNI. */
  abstract dniEnUso(dni: string): Promise<boolean>;

  /** Los componentes curriculares que existen entre los pedidos, con la vigencia de su área. */
  abstract componentesPorIds(ids: string[]): Promise<ComponenteParaValidar[]>;

  /**
   * Escribe en una sola transacción los cambios de la persona, del docente y de sus especialidades. Quitar una
   * especialidad con asignaciones de horario activas se rechaza con conflicto y no se escribe nada.
   */
  abstract guardarCambios(
    docenteId: string,
    personaId: string,
    cambios: CambiosDocente,
  ): Promise<void>;
}
