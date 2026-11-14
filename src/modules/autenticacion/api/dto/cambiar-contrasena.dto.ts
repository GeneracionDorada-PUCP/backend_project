import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ContrasenaNueva, LONGITUD_MAXIMA_CONTRASENA } from '../../dominio/politica-contrasena.js';

/**
 * @description DTO para cambiar la contraseña con la sesión iniciada: exige la contraseña actual y aplica
 * la política de contraseña a la nueva. La confirmación de la nueva contraseña se valida en la pantalla.
 */
export class CambiarContrasenaDto {
  @ApiProperty({
    description: 'Contraseña actual de la cuenta',
    example: 'ClaveActual2026!',
    format: 'password',
    maxLength: LONGITUD_MAXIMA_CONTRASENA,
  })
  @IsNotEmpty({ message: 'La contraseña actual es obligatoria' })
  @IsString({ message: 'La contraseña actual debe ser una cadena de texto' })
  @MaxLength(LONGITUD_MAXIMA_CONTRASENA, {
    message: `La contraseña actual no puede superar los ${LONGITUD_MAXIMA_CONTRASENA} caracteres`,
  })
  contrasenaActual: string;

  @ApiProperty({
    description: 'Nueva contraseña, distinta de la actual',
    example: 'ClaveNueva2026!',
    format: 'password',
    minLength: 8,
    maxLength: LONGITUD_MAXIMA_CONTRASENA,
  })
  @ContrasenaNueva()
  nuevaContrasena: string;
}
