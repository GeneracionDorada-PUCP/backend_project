/** Datos de la ficha de una persona, de su edición y de su alta; los comparten los casos de uso de personas. */
/** Datos personales que muestra la ficha de una persona; la fecha de nacimiento va como AAAA-MM-DD. */
export interface DatosFichaPersona {
  personaId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  dni: string;
  fechaNacimiento: string;
  genero: string | null;
  telefono: string | null;
  direccion: string | null;
}

/**
 * Datos personales que se pueden corregir en una persona sin perfil. Solo vienen los campos que se
 * cambian; `null` borra un dato opcional. El DNI y el correo de acceso no se editan por aquí.
 */
export interface CambiosDatosPersona {
  nombres?: string;
  dni?: string;
  /** Cambia el correo de acceso de la cuenta y el correo de contacto de la persona a la vez. */
  correoAcceso?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string | null;
  fechaNacimiento?: Date;
  genero?: string;
  telefono?: string | null;
  direccion?: string | null;
}

/** Si la persona tiene algún perfil de docente, estudiante o apoderado vigente (uno dado de baja no cuenta). */
export interface EstadoParaEdicion {
  tienePerfilVigente: boolean;
}

/** Datos de la persona que se crea en el alta. */
export interface DatosPersonaNueva {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  dni: string;
  fechaNacimiento: Date;
  genero: string;
  telefono?: string;
  direccion?: string;
  correo: string;
}

/**
 * @description Puerto de las personas como tales: su alta, la edición de sus datos y las comprobaciones de
 * DNI y de correo que esos casos de uso necesitan.
 */
export abstract class RepositorioPersonas {
  /** Perfiles vigentes de la persona; null si la persona no existe o está eliminada. */
  abstract estadoParaEdicion(personaId: string): Promise<EstadoParaEdicion | null>;

  /** Escribe solo los datos indicados, actualiza la fecha de modificación y devuelve la ficha resultante. */
  abstract actualizarDatosPersona(
    personaId: string,
    cambios: CambiosDatosPersona,
  ): Promise<DatosFichaPersona>;

  /**
   * Indica si existe una persona no eliminada con ese DNI. Con `excluirPersonaId` no cuenta a esa persona,
   * para poder comprobar un cambio de DNI sin chocar con el valor que ya tiene.
   */
  abstract existePersonaConDni(dni: string, excluirPersonaId?: string): Promise<boolean>;

  /** Indica si el correo ya es de una cuenta (en cualquier estado) o de una persona no eliminada. */
  abstract correoDeAccesoEnUso(correo: string): Promise<boolean>;

  /**
   * Indica si el correo ya es el de acceso de la cuenta de otra persona o el correo de otra persona no eliminada;
   * el que ya tiene la propia persona no cuenta, para poder reenviarlo sin chocar consigo misma.
   */
  abstract correoEnUsoPorOtro(correo: string, personaId: string): Promise<boolean>;

  /** Crea la persona (sin cuenta de acceso) y devuelve su identificador. */
  abstract crearPersona(datos: DatosPersonaNueva): Promise<{ id: string }>;

  /**
   * Compensación del alta de personas: borra definitivamente la fila de una persona
   * creada segundos antes en la misma solicitud y que aún no tiene cuenta. No es un borrado lógico
   * porque esa persona nunca llegó a existir para el resto del sistema; no debe usarse con personas
   * que ya tengan cuenta o datos asociados.
   */
  abstract eliminarPersona(personaId: string): Promise<void>;
}
