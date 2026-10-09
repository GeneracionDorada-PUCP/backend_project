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

/**
 * @description Representa un componente curricular (especialidad) asociado al docente
 */
export class ComponenteCurricularDocenteEntity {
  @ApiProperty({ description: 'ID del componente curricular (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre o denominación del componente curricular' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Código o descripción resumida del componente curricular',
    nullable: true,
  })
  codigo?: string | null;
}

export interface PrismaDocenteInput {
  id: string;
  codigo_docente: string;
  fecha_ingreso: Date;
  activo: boolean;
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
  docente_componente?: Array<{
    componente_curricular: {
      id: string;
      nombre: string;
      codigo: string;
    };
  }>;
}

/**
 * @description Entidad de respuesta que expone la información completa de un docente
 */
export class DocenteEntity {
  @ApiProperty({ description: 'Identificador único del docente (UUID)' })
  id: string;

  @ApiProperty({ description: 'Código institucional del docente' })
  codigoDocente: string;

  @ApiProperty({ description: 'Fecha de ingreso a la institución educativa' })
  fechaIngreso: Date;

  @ApiProperty({ description: 'Indica si el docente se encuentra activo' })
  activo: boolean;

  @ApiProperty({
    description: 'Datos personales del docente',
    type: PersonaDocenteEntity,
  })
  persona: PersonaDocenteEntity;

  @ApiProperty({
    description: 'Especialidades / Componentes curriculares asignados al docente',
    type: [ComponenteCurricularDocenteEntity],
  })
  componentesCurriculares: ComponenteCurricularDocenteEntity[];

  constructor(partial?: Partial<DocenteEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma con sus relaciones a una instancia de DocenteEntity
   * @param record Registro de docente con persona y docente_componente incluidos
   * @returns Instancia de DocenteEntity tipada
   */
  static fromPrisma(record: PrismaDocenteInput): DocenteEntity {
    const componentes: ComponenteCurricularDocenteEntity[] = (
      record.docente_componente ?? []
    ).map((rel) => ({
      id: rel.componente_curricular.id,
      nombre: rel.componente_curricular.nombre,
      codigo: rel.componente_curricular.codigo,
    }));

    return new DocenteEntity({
      id: record.id,
      codigoDocente: record.codigo_docente,
      fechaIngreso: record.fecha_ingreso,
      activo: record.activo,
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
      componentesCurriculares: componentes,
    });
  }
}

