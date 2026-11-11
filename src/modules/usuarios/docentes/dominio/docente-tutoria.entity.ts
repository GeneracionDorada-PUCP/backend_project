import { ApiProperty } from '@nestjs/swagger';
import { GradoTutoriaEntity } from './grado-tutoria.entity.js';
import { AnioEscolarTutoriaEntity } from './anio-escolar-tutoria.entity.js';

export interface PrismaSeccionTutoriaInput {
  id: string;
  nombre: string;
  aforo: number;
  grado: {
    id: string;
    nombre: string;
  };
  anio_escolar: {
    id: string;
    anio: number;
    activo: string;
  };
}

/**
 * @description Entidad de respuesta para las secciones donde el docente ejerce tutoría
 */
export class DocenteTutoriaEntity {
  @ApiProperty({ description: 'ID de la sección grado año (UUID)' })
  seccionId: string;

  @ApiProperty({ description: 'Identificador único de la sección (alias de seccionId)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección', example: 'Sección A' })
  seccionNombre: string;

  @ApiProperty({
    description: 'Nombre de la sección (alias de seccionNombre)',
    example: 'Sección A',
  })
  nombre: string;

  @ApiProperty({ description: 'Aforo máximo de estudiantes en la sección', example: 30 })
  aforo: number;

  @ApiProperty({
    description: 'Información del grado al que pertenece la sección',
    type: GradoTutoriaEntity,
  })
  grado: GradoTutoriaEntity;

  @ApiProperty({
    description: 'Información del año escolar correspondiente a la sección',
    type: AnioEscolarTutoriaEntity,
  })
  anioEscolar: AnioEscolarTutoriaEntity;

  constructor(partial?: Partial<DocenteTutoriaEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma a la entidad DocenteTutoriaEntity
   * @param record Registro de seccion_grado_anio con grado y anio_escolar incluidos
   * @returns Instancia de DocenteTutoriaEntity
   */
  static fromPrisma(record: PrismaSeccionTutoriaInput): DocenteTutoriaEntity {
    const nombreGrado = record.grado.nombre;
    const lower = nombreGrado.toLowerCase();
    const nivel = lower.includes('secundaria')
      ? 'Secundaria'
      : lower.includes('primaria')
        ? 'Primaria'
        : lower.includes('inicial')
          ? 'Inicial'
          : null;

    return new DocenteTutoriaEntity({
      seccionId: record.id,
      id: record.id,
      seccionNombre: record.nombre,
      nombre: record.nombre,
      aforo: record.aforo,
      grado: {
        id: record.grado.id,
        nombre: record.grado.nombre,
        nivel,
      },
      anioEscolar: {
        id: record.anio_escolar.id,
        anio: record.anio_escolar.anio,
        estado: record.anio_escolar.activo,
      },
    });
  }
}
