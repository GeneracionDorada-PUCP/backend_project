import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Longitud máxima razonable de un token de enlace (el real tiene 43 caracteres): corta cuerpos desproporcionados. */
export const LONGITUD_MAXIMA_TOKEN = 200;

/**
 * @description DTO para comprobar, sin consumirlo, que el enlace de restablecimiento sirve
 */
export class ValidarEnlaceDto {
  @ApiProperty({ description: 'Token que viaja en el enlace del correo', example: 'k3J9...' })
  @IsNotEmpty({ message: 'El enlace no es válido' })
  @IsString({ message: 'El enlace no es válido' })
  @MaxLength(LONGITUD_MAXIMA_TOKEN, { message: 'El enlace no es válido' })
  token: string;
}
