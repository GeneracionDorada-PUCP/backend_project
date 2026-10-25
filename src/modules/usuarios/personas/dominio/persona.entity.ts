import { ApiProperty } from '@nestjs/swagger';

export interface InformacionDocente {
  id: string;
  codigo_docente: string;
  activo: boolean;
}

export interface InformacionEstudiante {
  id: string;
  codigo_estudiante: string;
  fecha_eliminacion: Date | null;
}

export interface InformacionApoderado {
  id: string;
}

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Entidad que define la estructura de salida para una persona con sus roles asociados
 */
export class PersonaEntity {
  @ApiProperty({ description: 'Identificador unico de la persona' })
  id: string;

  @ApiProperty({ description: 'Nombres de la persona' })
  nombres: string;

  @ApiProperty({ description: 'Apellido paterno de la persona' })
  apellido_paterno: string;

  @ApiProperty({ description: 'Apellido materno de la persona', nullable: true })
  apellido_materno: string | null;

  @ApiProperty({ description: 'Documento Nacional de Identidad' })
  dni: string;

  @ApiProperty({ description: 'Correo electronico de contacto', nullable: true })
  correo: string | null;

  @ApiProperty({ description: 'Telefono de contacto', nullable: true })
  telefono: string | null;

  @ApiProperty({
    description: 'Roles activos o asignados a la persona en el sistema',
    example: ['docente'],
    isArray: true,
  })
  roles: string[];

  @ApiProperty({
    description: 'Informacion del rol de docente si corresponde',
    nullable: true,
  })
  docente: InformacionDocente | null;

  @ApiProperty({
    description: 'Informacion del rol de estudiante si corresponde',
    nullable: true,
  })
  estudiante: InformacionEstudiante | null;

  @ApiProperty({
    description: 'Informacion del rol de apoderado si corresponde',
    nullable: true,
  })
  apoderado: InformacionApoderado | null;

  @ApiProperty({
    description: 'Indica si la persona ya posee cuenta de usuario en el sistema',
    required: false,
  })
  tiene_cuenta?: boolean;
}
