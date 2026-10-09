import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsUUID } from 'class-validator';

export class GenerarCredencialesApoderadoDto {
  @ApiProperty({
    description:
      'Identificador único de la persona registrada como apoderado (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El ID de la persona es obligatorio' })
  @IsUUID('4', { message: 'El ID de la persona debe ser un UUID v4 válido' })
  personaId: string;

  @ApiProperty({
    description:
      'Correo electrónico de acceso con el cual el apoderado iniciará sesión',
    example: 'apoderado.perez@correo.com',
  })
  @IsNotEmpty({ message: 'El correo de acceso es obligatorio' })
  @IsEmail({}, { message: 'El correo de acceso debe ser un email válido' })
  correoAcceso: string;
}
