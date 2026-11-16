import { Prisma, estado_cuenta } from '@prisma/client';

/**
 * Lo que se escribe en la cuenta cuando queda con una contraseña definitiva: el hash, la cuenta activa, el
 * contador de intentos en cero, sin bloqueo y con la hora del cambio, que cierra las sesiones emitidas antes.
 * Lo usan por igual el cambio de contraseña, el primer acceso y el restablecimiento, para que esa lista viva
 * en un solo lugar.
 */
export function datosContrasenaDefinitiva(
  contrasenaHash: string,
  ahora: Date,
): Prisma.cuenta_usuarioUpdateInput {
  return {
    contrasena_hash: contrasenaHash,
    estado: estado_cuenta.ACTIVA,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    contrasena_cambiada_en: ahora,
    fecha_modificacion: ahora,
  };
}
