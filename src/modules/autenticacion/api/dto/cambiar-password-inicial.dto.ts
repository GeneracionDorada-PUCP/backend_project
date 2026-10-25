import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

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
  @IsNotEmpty({ message: 'La nueva contraseña es obligatoria' })
  @IsString({ message: 'La contraseña debe ser una cadena de texto' })
  @Length(8, 72, {
    message: 'La contraseña debe tener entre 8 y 72 caracteres',
  })
  @Matches(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{}|;:,.<>?])/,
    {
      message:
        'La contraseña debe contener mayúscula, minúscula, número y símbolo',
    },
  )
  nuevaContrasena: string;
}
