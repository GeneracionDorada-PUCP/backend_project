import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  seccion_grado_anio as PrismaSeccionGradoAnio,
  grado as PrismaGrado,
  anio_escolar as PrismaAnioEscolar,
  docente as PrismaDocente,
  espacio as PrismaEspacio,
  persona as PrismaPersona,
} from '@prisma/client';
import { GradoEntity } from '../../grados/dominio/grado.entity.js';
import { AnioEscolarEntity } from '../../anios-escolares/dominio/anio-escolar.entity.js';
import { DocenteTutorResumenEntity } from './docente-tutor-resumen.entity.js';

export type PrismaSeccionWithRelations = PrismaSeccionGradoAnio & {
  grado?: PrismaGrado;
  anio_escolar?: PrismaAnioEscolar;
  docente?: (PrismaDocente & { persona?: PrismaPersona | null }) | null;
  espacio?: PrismaEspacio | null;
};

/** Aula base de una sección, con lo mínimo que necesita quien la muestra. */
export class EspacioDeSeccionEntity {
  @ApiProperty({
    description: 'Identificador del espacio',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({ description: 'Nombre del espacio', example: 'Aula 1.° A' })
  nombre: string;

  @ApiProperty({ description: 'Capacidad del espacio', example: 35 })
  capacidad: number;
}

/**
 * @description Entidad de dominio que representa una sección grado año
 */
export class SeccionGradoAnioEntity {
  @ApiProperty({
    description: 'Identificador único de la sección (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Nombre o denominación de la sección (ej. "A", "B", "Única")',
    example: 'A',
  })
  nombre: string;

  @ApiProperty({
    description: 'Aforo máximo de estudiantes en la sección',
    example: 30,
  })
  aforo: number;

  @ApiProperty({
    description: 'Identificador UUID del grado escolar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  gradoId: string;

  @ApiProperty({
    description: 'Identificador UUID del año escolar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  anioEscolarId: string;

  @ApiPropertyOptional({
    description: 'Identificador UUID del docente asignado como tutor',
    example: '123e4567-e89b-12d3-a456-426614174000',
    nullable: true,
  })
  tutorDocenteId?: string | null;

  @ApiPropertyOptional({
    description: 'Datos del grado escolar asociado',
    type: () => GradoEntity,
  })
  grado?: GradoEntity;

  @ApiPropertyOptional({
    description: 'Datos del año escolar asociado',
    type: () => AnioEscolarEntity,
  })
  anioEscolar?: AnioEscolarEntity;

  @ApiPropertyOptional({
    description: 'Datos del docente tutor asignado',
    type: () => DocenteTutorResumenEntity,
    nullable: true,
  })
  docente?: DocenteTutorResumenEntity | null;

  @ApiPropertyOptional({
    description: 'Identificador UUID del espacio que es el aula base de la sección',
    nullable: true,
  })
  espacioId?: string | null;

  @ApiPropertyOptional({
    description: 'Aula base de la sección',
    type: () => EspacioDeSeccionEntity,
    nullable: true,
  })
  espacio?: EspacioDeSeccionEntity | null;

  constructor(partial?: Partial<SeccionGradoAnioEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma con relaciones a SeccionGradoAnioEntity
   */
  static fromPrisma(record: PrismaSeccionWithRelations): SeccionGradoAnioEntity {
    let docente: DocenteTutorResumenEntity | null = null;
    if (record.docente) {
      docente = {
        id: record.docente.id,
        codigoDocente: record.docente.codigo_docente,
        activo: record.docente.activo,
        persona: record.docente.persona
          ? {
              id: record.docente.persona.id,
              nombres: record.docente.persona.nombres,
              apellidoPaterno: record.docente.persona.apellido_paterno,
              apellidoMaterno: record.docente.persona.apellido_materno,
              dni: record.docente.persona.dni,
              fechaNacimiento: record.docente.persona.fecha_nacimiento,
              genero: record.docente.persona.genero,
              direccion: record.docente.persona.direccion,
              telefono: record.docente.persona.telefono,
              correo: record.docente.persona.correo,
            }
          : undefined,
      };
    }

    return new SeccionGradoAnioEntity({
      id: record.id,
      nombre: record.nombre,
      aforo: record.aforo,
      gradoId: record.grado_id,
      anioEscolarId: record.anio_escolar_id,
      tutorDocenteId: record.tutor_docente_id,
      grado: record.grado ? GradoEntity.fromPrisma(record.grado) : undefined,
      anioEscolar: record.anio_escolar
        ? AnioEscolarEntity.fromPrisma(record.anio_escolar)
        : undefined,
      docente,
      espacioId: record.espacio_id ?? null,
      espacio: record.espacio
        ? {
            id: record.espacio.id,
            nombre: record.espacio.nombre,
            capacidad: record.espacio.capacidad,
          }
        : null,
    });
  }
}
