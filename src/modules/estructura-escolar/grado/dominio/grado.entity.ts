import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { grado as PrismaGrado } from '@prisma/client';

/**
 * @description Representación resumida de una sección asociada a un grado en un año escolar
 */
export class SeccionGradoResumenEntity {
  @ApiProperty({ description: 'Identificador único de la sección (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección (ej. A, B, Única)' })
  nombre: string;

  @ApiProperty({ description: 'Aforo máximo de estudiantes en la sección' })
  aforo: number;

  @ApiPropertyOptional({
    description: 'Nombre completo del docente tutor asignado',
    nullable: true,
  })
  docenteTutor?: string | null;
}

export type PrismaGradoWithRelations = PrismaGrado & {
  seccion_grado_anio?: Array<{
    id: string;
    nombre: string;
    aforo: number;
    docente?: {
      persona?: {
        nombres: string;
        apellido_paterno: string;
        apellido_materno?: string | null;
      } | null;
    } | null;
  }>;
};

/**
 * @description Entidad de dominio que representa un grado escolar
 */
export class GradoEntity {
  @ApiProperty({
    description: 'Identificador único del grado escolar (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Nombre del grado escolar',
    example: '1° de Primaria',
  })
  nombre: string;

  @ApiProperty({
    description: 'Indica si el grado está vigente para asignaciones escolares',
    example: true,
  })
  vigente: boolean;

  @ApiProperty({
    description: 'Edad mínima recomendada en años cumplidos',
    example: 6,
  })
  edadInferior: number;

  @ApiProperty({
    description: 'Edad máxima recomendada en años cumplidos',
    example: 7,
  })
  edadSuperior: number;

  @ApiProperty({
    description: 'Fecha y hora de creación del registro',
  })
  fechaCreacion: Date;

  @ApiProperty({
    description: 'Fecha y hora de última modificación del registro',
  })
  fechaModificacion: Date;

  @ApiPropertyOptional({
    description: 'Fecha y hora de borrado lógico (null si está activo)',
    nullable: true,
  })
  fechaEliminacion?: Date | null;

  @ApiPropertyOptional({
    description: 'Lista de secciones asociadas para el año escolar consultado',
    type: [SeccionGradoResumenEntity],
  })
  secciones?: SeccionGradoResumenEntity[];

  constructor(partial?: Partial<GradoEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma (con relaciones opcionales) a GradoEntity
   */
  static fromPrisma(record: PrismaGradoWithRelations): GradoEntity {
    const secciones = record.seccion_grado_anio?.map((sec) => {
      let docenteTutor: string | null = null;
      if (sec.docente?.persona) {
        const { nombres, apellido_paterno, apellido_materno } = sec.docente.persona;
        docenteTutor = `${nombres} ${apellido_paterno}${apellido_materno ? ' ' + apellido_materno : ''}`;
      }
      return {
        id: sec.id,
        nombre: sec.nombre,
        aforo: sec.aforo,
        docenteTutor,
      };
    });

    return new GradoEntity({
      id: record.id,
      nombre: record.nombre,
      vigente: record.vigente,
      edadInferior: record.edad_inferior,
      edadSuperior: record.edad_superior,
      fechaCreacion: record.fecha_creacion,
      fechaModificacion: record.fecha_modificacion,
      fechaEliminacion: record.fecha_eliminacion,
      secciones,
    });
  }
}
