import { applyDecorators } from '@nestjs/common';
import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

/** Menor cantidad de caracteres que admite una contraseña. */
export const LONGITUD_MINIMA_CONTRASENA = 8;

/** Mayor cantidad de caracteres que admite una contraseña (bcrypt solo procesa los primeros 72 bytes). */
export const LONGITUD_MAXIMA_CONTRASENA = 72;

/** Exige al menos una minúscula, una mayúscula, un número y un símbolo, en cualquier posición. */
const PATRON_COMPOSICION = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{}|;:,.<>?])/;

/**
 * Política de contraseña del sistema. La aplican por igual el primer acceso, el cambio dentro de la
 * sesión y la recuperación: se decora el campo con la contraseña nueva y no hay otra copia de la regla.
 */
export function ContrasenaNueva(): PropertyDecorator {
  return applyDecorators(
    IsNotEmpty({ message: 'La nueva contraseña es obligatoria' }),
    IsString({ message: 'La contraseña debe ser una cadena de texto' }),
    Length(LONGITUD_MINIMA_CONTRASENA, LONGITUD_MAXIMA_CONTRASENA, {
      message: `La contraseña debe tener entre ${LONGITUD_MINIMA_CONTRASENA} y ${LONGITUD_MAXIMA_CONTRASENA} caracteres`,
    }),
    Matches(PATRON_COMPOSICION, {
      message: 'La contraseña debe contener mayúscula, minúscula, número y símbolo',
    }),
  );
}
