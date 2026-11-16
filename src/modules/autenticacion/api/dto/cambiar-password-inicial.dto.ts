import { ApiProperty } from '@nestjs/swagger';
import { ContrasenaNueva } from '../../dominio/politica-contrasena.js';

/**
 * @description DTO para el establecimiento obligatorio de contraseña en el primer acceso
 */
export class CambiarPasswordInicialDto {
  @ApiProperty({
    description: 'Nueva contraseña elegida por el usuario',
    example: 'ClaveSegura2026!',
    minLength: 8,
    maxLength: 72,
  })
  @ContrasenaNueva()
  nuevaContrasena: string;
}
