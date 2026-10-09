import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { CredencialesLogin } from '../../dominio/autenticacion.types.js';

export class LoginDto implements CredencialesLogin {
  @ApiProperty({
    description: 'Correo de acceso de la cuenta',
    example: 'docente@colegio.edu.pe',
  })
  @IsNotEmpty({ message: 'El correo de acceso es obligatorio' })
  @IsEmail({}, { message: 'El correo de acceso debe ser un email válido' })
  correoAcceso: string;

  @ApiProperty({
    description: 'Contraseña de la cuenta',
    example: 'MiContrasenaSegura123',
    format: 'password',
  })
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @IsString({ message: 'La contraseña debe ser una cadena de texto' })
  contrasena: string;
}
