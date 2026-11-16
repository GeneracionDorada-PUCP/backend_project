import type { estado_cuenta } from '@prisma/client';
import type { PrismaCuentaUsuarioWithRelations } from '../entities/cuenta-usuario.entity.js';

/** Cuenta de acceso con su persona y sus roles ya cargados. */
export type CuentaConRelaciones = PrismaCuentaUsuarioWithRelations & {
  persona: NonNullable<PrismaCuentaUsuarioWithRelations['persona']>;
  cuenta_rol: NonNullable<PrismaCuentaUsuarioWithRelations['cuenta_rol']>;
};

/**
 * Lo que la recuperación de contraseña necesita saber de una cuenta: a quién escribirle y si está habilitada. Son
 * solo datos de la propia cuenta, para que buscarla sea una única consulta exista o no.
 */
export interface CuentaParaRecuperacion {
  id: string;
  correoAcceso: string;
  estado: estado_cuenta;
  personaId: string;
}

/** Lo que hace falta de una persona para generarle credenciales: su id y su nombre. */
export interface PersonaParaCuenta {
  id: string;
  nombres: string;
  apellidoPaterno: string;
}

/** Datos de la cuenta pendiente de primer acceso que se crea para una persona. */
export interface DatosCuentaTemporal {
  personaId: string;
  correoAcceso: string;
  contrasenaHash: string;
  rolId: string;
}

/**
 * @description Puerto de persistencia de las cuentas de acceso, para las operaciones de contraseña: leer
 * la cuenta, guardar una contraseña nueva y guardar el contador de intentos fallidos.
 */
export abstract class RepositorioCuentas {
  /** Devuelve la cuenta con su persona y sus roles, o `null` si no existe. */
  abstract buscarPorId(cuentaId: string): Promise<CuentaConRelaciones | null>;

  /** Devuelve la cuenta con ese correo de acceso, con su persona y sus roles, o `null` si no existe. */
  abstract buscarPorCorreoConRelaciones(correoAcceso: string): Promise<CuentaConRelaciones | null>;

  /**
   * Anota un inicio de sesión correcto: contador de intentos en cero, sin bloqueo y con la hora del último
   * acceso. Devuelve la cuenta ya actualizada, con su persona y sus roles.
   */
  abstract registrarAccesoCorrecto(cuentaId: string, ahora: Date): Promise<CuentaConRelaciones>;

  /** Devuelve la cuenta con ese correo de acceso y el id de su persona, o `null` si no existe. */
  abstract buscarPorCorreo(correoAcceso: string): Promise<CuentaParaRecuperacion | null>;

  /**
   * Guarda la contraseña definitiva en una sola escritura: deja la cuenta activa, el contador de
   * intentos en cero, sin bloqueo, y anota la hora del cambio, que cierra las sesiones emitidas antes. También
   * anula los enlaces de restablecimiento pendientes de la cuenta.
   *
   * @param contrasenaHash hash de la contraseña, ya calculado
   * @param ahora hora del cambio, tomada de la aplicación
   */
  abstract guardarContrasena(cuentaId: string, contrasenaHash: string, ahora: Date): Promise<void>;

  /** Guarda el contador de intentos fallidos y el bloqueo temporal; `null` limpia el bloqueo. */
  abstract guardarIntentosFallidos(
    cuentaId: string,
    intentos: number,
    bloqueadoHasta: Date | null,
  ): Promise<void>;

  /** Devuelve la persona con su nombre, o `null` si no existe. */
  abstract buscarPersona(personaId: string): Promise<PersonaParaCuenta | null>;

  /** Indica si la persona ya tiene una cuenta de acceso. */
  abstract personaTieneCuenta(personaId: string): Promise<boolean>;

  /** Indica si el correo de acceso ya lo usa alguna cuenta. */
  abstract correoEnUso(correoAcceso: string): Promise<boolean>;

  /** Devuelve el id del rol con ese nombre, o `null` si no está configurado. */
  abstract buscarRolPorNombre(nombre: string): Promise<{ id: string } | null>;

  /** Indica si la persona está registrada como apoderado y no fue eliminada. */
  abstract personaEsApoderado(personaId: string): Promise<boolean>;

  /** Crea la cuenta pendiente de primer acceso y le asigna su rol, en una sola transacción. */
  abstract crearCuentaTemporal(datos: DatosCuentaTemporal): Promise<{ id: string }>;
}
