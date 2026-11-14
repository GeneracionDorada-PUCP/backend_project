import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ContrasenaNueva } from '../../dominio/politica-contrasena.js';
import { LONGITUD_MAXIMA_TOKEN } from './validar-enlace.dto.js';

/**
 * @description DTO para definir la contraseña nueva con el enlace de restablecimiento (TR-H15). La
 * confirmación de la contraseña se valida en la pantalla, no en el backend.
 */
export class RestablecerContrasenaDto {
  @ApiProperty({ description: 'Token que viaja en el enlace del correo', example: 'k3J9...' })
  @IsNotEmpty({ message: 'El enlace no es válido' })
  @IsString({ message: 'El enlace no es válido' })
  @MaxLength(LONGITUD_MAXIMA_TOKEN, { message: 'El enlace no es válido' })
  token: string;

  @ApiProperty({
    description: 'Nueva contraseña que cumple la política del sistema',
    example: 'ClaveNueva2026!',
    format: 'password',
    minLength: 8,
    maxLength: 72,
  })
  @ContrasenaNueva()
  nuevaContrasena: string;
}
