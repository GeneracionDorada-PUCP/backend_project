import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Representa la información personal de un docente
 */
export class PersonaDocenteEntity {
  @ApiProperty({ description: 'ID de la persona (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombres de la persona' })
  nombres: string;

  @ApiProperty({ description: 'Apellidos de la persona' })
  apellidos: string;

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
  fecha_ingreso: Date | null;
  activo: boolean;
  persona: {
    id: string;
    nombres: string;
    apellidos: string;
    dni: string;
    fecha_nacimiento?: Date | null;
    genero?: string | null;
    direccion?: string | null;
    telefono?: string | null;
    correo?: string | null;
  };
  docente_componente_curricular?: Array<{
    componente_curricular: {
      id: string;
      descripcion?: string | null;
      horas_semanas?: number | null;
      area_curricular?: {
        id: string;
        nombre: string;
      } | null;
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
   * @param record Registro de docente con persona y docente_componente_curricular incluidos
   * @returns Instancia de DocenteEntity tipada
   */
  static fromPrisma(record: PrismaDocenteInput): DocenteEntity {
    const componentes: ComponenteCurricularDocenteEntity[] = (
      record.docente_componente_curricular ?? []
    ).map((rel) => {
      const comp = rel.componente_curricular;
      const nombre = comp.area_curricular
        ? comp.area_curricular.nombre
        : (comp.descripcion ?? 'Componente Curricular');
      const codigo = comp.descripcion ?? comp.id.slice(0, 8);

      return {
        id: comp.id,
        nombre,
        codigo,
      };
    });

    return new DocenteEntity({
      id: record.id,
      codigoDocente: record.codigo_docente,
      fechaIngreso: record.fecha_ingreso ?? new Date(),
      activo: record.activo,
      persona: {
        id: record.persona.id,
        nombres: record.persona.nombres,
        apellidos: record.persona.apellidos,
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

