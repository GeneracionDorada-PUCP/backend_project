import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Entidad de salida para la consulta y actualizacion del propio perfil de usuario (TR-H14 y TR-H17).
 * Expone los datos de identidad y acceso (modo lectura) junto con los datos de contacto (editables).
 */
export class PerfilUsuarioEntity {
  @ApiProperty({
    description: 'Identificador UUID de la cuenta de usuario autenticada',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador UUID de la persona asociada a la cuenta',
    example: '987e6543-e21b-12d3-a456-426614174999',
  })
  personaId: string;

  @ApiProperty({
    description: 'Nombres registrados de la persona (inmutable por el usuario)',
    example: 'Carlos Alberto',
  })
  nombres: string;

  @ApiProperty({
    description: 'Apellido paterno de la persona (inmutable por el usuario)',
    example: 'Ramírez',
  })
  apellidoPaterno: string;

  @ApiProperty({
    description: 'Apellido materno de la persona (inmutable por el usuario)',
    example: 'Quispe',
    nullable: true,
  })
  apellidoMaterno: string | null;

  @ApiProperty({
    description: 'Documento Nacional de Identidad (inmutable por el usuario)',
    example: '71234567',
  })
  dni: string;

  @ApiProperty({
    description: 'Fecha de nacimiento en formato YYYY-MM-DD (inmutable por el usuario)',
    example: '1988-05-14',
  })
  fechaNacimiento: string;

  @ApiProperty({
    description: 'Género registrado de la persona (inmutable por el usuario)',
    example: 'Masculino',
    nullable: true,
  })
  genero: string | null;

  @ApiProperty({
    description: 'Correo institucional de acceso a la cuenta (inmutable por el usuario)',
    example: 'carlos.ramirez@colegio.edu.pe',
  })
  correoAcceso: string;

  @ApiProperty({
    description: 'Roles asignados a la cuenta de usuario en el sistema (inmutable por el usuario)',
    example: ['Docente', 'Tutor'],
    isArray: true,
  })
  roles: string[];

  @ApiProperty({
    description: 'Teléfono de contacto personal (editable en TR-H17)',
    example: '987654321',
    nullable: true,
  })
  telefono: string | null;

  @ApiProperty({
    description: 'Correo electrónico de contacto personal (editable en TR-H17)',
    example: 'carlos.personal@correo.com',
    nullable: true,
  })
  correo: string | null;

  @ApiProperty({
    description: 'Dirección domiciliaria de contacto (editable en TR-H17)',
    example: 'Av. Los Próceres 450, Surco',
    nullable: true,
  })
  direccion: string | null;
}

