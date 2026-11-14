import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, MaxLength } from 'class-validator';

/**
 * @description DTO para pedir el enlace de restablecimiento de contraseña desde el login (TR-H15)
 */
export class RecuperarContrasenaDto {
  @ApiProperty({
    description: 'Correo de acceso de la cuenta',
    example: 'docente@colegio.edu.pe',
    maxLength: 150,
  })
  @IsNotEmpty({ message: 'El correo de acceso es obligatorio' })
  @IsEmail({}, { message: 'El correo de acceso debe ser un email válido' })
  @MaxLength(150, { message: 'El correo de acceso no puede superar los 150 caracteres' })
  correoAcceso: string;
}
