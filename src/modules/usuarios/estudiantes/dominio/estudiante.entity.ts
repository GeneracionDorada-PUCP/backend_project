import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';

/**
 * @description Representa los datos personales de un estudiante o apoderado
 */
export class PersonaEstudianteEntity {
  @ApiProperty({ description: 'ID de la persona (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombres de la persona' })
  nombres: string;

  @ApiProperty({ description: 'Apellido paterno de la persona' })
  apellidoPaterno: string;

  @ApiPropertyOptional({ description: 'Apellido materno de la persona', nullable: true })
  apellidoMaterno: string | null;

  @ApiProperty({ description: 'Documento Nacional de Identidad' })
  dni: string;

  @ApiPropertyOptional({ description: 'Fecha de nacimiento', nullable: true })
  fechaNacimiento?: Date | null;

  @ApiPropertyOptional({ description: 'Género de la persona', nullable: true })
  genero?: string | null;

  @ApiPropertyOptional({ description: 'Dirección domiciliaria', nullable: true })
  direccion?: string | null;

  @ApiPropertyOptional({ description: 'Teléfono de contacto', nullable: true })
  telefono?: string | null;

  @ApiPropertyOptional({ description: 'Correo electrónico de contacto', nullable: true })
  correo?: string | null;
}

/**
 * @description Representa la vinculación de un apoderado con el estudiante
 */
export class ApoderadoEstudianteEntity {
  @ApiProperty({ description: 'ID del apoderado (UUID)' })
  id: string;

  @ApiProperty({ description: 'Parentesco con el estudiante', enum: parentesco })
  parentesco: parentesco;

  @ApiProperty({ description: 'Indica si es el apoderado principal' })
  esPrincipal: boolean;

  @ApiPropertyOptional({
    description: 'Información personal del apoderado',
    type: PersonaEstudianteEntity,
  })
  persona?: PersonaEstudianteEntity;
}

export interface PrismaEstudianteRecord {
  id: string;
  codigo_estudiante: string;
  fecha_creacion: Date;
  fecha_modificacion: Date;
  fecha_eliminacion: Date | null;
  persona: {
    id: string;
    nombres: string;
    apellido_paterno: string;
    apellido_materno: string | null;
    dni: string;
    fecha_nacimiento?: Date | null;
    genero?: string | null;
    direccion?: string | null;
    telefono?: string | null;
    correo?: string | null;
  };
  estudiante_apoderado?: Array<{
    parentesco: parentesco;
    es_principal: boolean;
    apoderado: {
      id: string;
      persona?: {
        id: string;
        nombres: string;
        apellido_paterno: string;
        apellido_materno: string | null;
        dni: string;
        fecha_nacimiento?: Date | null;
        genero?: string | null;
        direccion?: string | null;
        telefono?: string | null;
        correo?: string | null;
      };
    };
  }>;
}

/**
 * @description Entidad de salida para el recurso Estudiante con su persona y apoderados
 */
export class EstudianteEntity {
  @ApiProperty({ description: 'Identificador único del estudiante (UUID)' })
  id: string;

  @ApiProperty({ description: 'Código único institucional del estudiante' })
  codigoEstudiante: string;

  @ApiProperty({ description: 'Indica si el estudiante se encuentra activo en el sistema' })
  activo: boolean;

  @ApiProperty({ description: 'Fecha de creación del registro' })
  fechaCreacion: Date;

  @ApiProperty({ description: 'Fecha de última modificación del registro' })
  fechaModificacion: Date;

  @ApiPropertyOptional({ description: 'Fecha de eliminación lógica', nullable: true })
  fechaEliminacion?: Date | null;

  @ApiProperty({
    description: 'Datos personales del estudiante',
    type: PersonaEstudianteEntity,
  })
  persona: PersonaEstudianteEntity;

  @ApiPropertyOptional({
    description: 'Lista de apoderados vinculados al estudiante',
    type: [ApoderadoEstudianteEntity],
  })
  apoderados?: ApoderadoEstudianteEntity[];

  constructor(partial?: Partial<EstudianteEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma a la entidad EstudianteEntity
   */
  static fromPrisma(record: PrismaEstudianteRecord): EstudianteEntity {
    const apoderados = (record.estudiante_apoderado ?? []).map((rel) => {
      const apod = rel.apoderado;
      return {
        id: apod.id,
        parentesco: rel.parentesco,
        esPrincipal: rel.es_principal,
        persona: apod.persona
          ? {
              id: apod.persona.id,
              nombres: apod.persona.nombres,
              apellidoPaterno: apod.persona.apellido_paterno,
              apellidoMaterno: apod.persona.apellido_materno,
              dni: apod.persona.dni,
              fechaNacimiento: apod.persona.fecha_nacimiento ?? null,
              genero: apod.persona.genero ?? null,
              direccion: apod.persona.direccion ?? null,
              telefono: apod.persona.telefono ?? null,
              correo: apod.persona.correo ?? null,
            }
          : undefined,
      };
    });

    return new EstudianteEntity({
      id: record.id,
      codigoEstudiante: record.codigo_estudiante,
      activo: record.fecha_eliminacion === null,
      fechaCreacion: record.fecha_creacion,
      fechaModificacion: record.fecha_modificacion,
      fechaEliminacion: record.fecha_eliminacion,
      persona: {
        id: record.persona.id,
        nombres: record.persona.nombres,
        apellidoPaterno: record.persona.apellido_paterno,
        apellidoMaterno: record.persona.apellido_materno,
        dni: record.persona.dni,
        fechaNacimiento: record.persona.fecha_nacimiento ?? null,
        genero: record.persona.genero ?? null,
        direccion: record.persona.direccion ?? null,
        telefono: record.persona.telefono ?? null,
        correo: record.persona.correo ?? null,
      },
      apoderados,
    });
  }
}
