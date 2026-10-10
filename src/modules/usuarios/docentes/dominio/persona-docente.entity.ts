import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Representa la información personal de un docente
 */
export class PersonaDocenteEntity {
  @ApiProperty({ description: 'ID de la persona (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombres de la persona' })
  nombres: string;

  @ApiProperty({ description: 'Apellido paterno de la persona' })
  apellidoPaterno: string;

  @ApiProperty({ description: 'Apellido materno de la persona', nullable: true })
  apellidoMaterno: string | null;

  @ApiProperty({ description: 'Documento Nacional de Identidad' })
  dni: string;

  @ApiPropertyOptional({ description: 'Fecha de nacimiento', nullable: true })
  fechaNacimiento?: Date | null;

  @ApiPropertyOptional({ description: 'Género de la persona', nullable: true })
  genero?: string | null;

  @ApiPropertyOptional({ description: 'Dirección de residencia', nullable: true })
  direccion?: string | null;

  @ApiPropertyOptional({ description: 'Teléfono de contacto', nullable: true })
  telefono?: string | null;

  @ApiPropertyOptional({ description: 'Correo electrónico de contacto', nullable: true })
  correo?: string | null;
}
