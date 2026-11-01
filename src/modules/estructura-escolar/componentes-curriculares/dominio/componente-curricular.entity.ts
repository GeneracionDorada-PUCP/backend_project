import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  componente_curricular as PrismaComponenteCurricular,
  area_curricular as PrismaAreaCurricular,
  competencia as PrismaCompetencia,
  componente_grado as PrismaComponenteGrado,
  grado as PrismaGrado,
} from '@prisma/client';
import { AreaCurricularEntity } from '../../areas-curriculares/dominio/area-curricular.entity.js';

export type PrismaComponenteCurricularWithRelations = PrismaComponenteCurricular & {
  area_curricular?: (PrismaAreaCurricular & { competencia?: PrismaCompetencia[] }) | null;
  componente_grado?: (PrismaComponenteGrado & { grado?: PrismaGrado })[];
};

/**
 * @description Resumen de un grado en el que se aplica un componente curricular
 */
export class GradoComponenteResumenEntity {
  @ApiProperty({
    description: 'Identificador único del grado (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({ description: 'Nombre del grado', example: '1.° de Secundaria' })
  nombre: string;
}

/**
 * @description Resumen de una competencia que evalúa el área curricular del componente
 */
export class CompetenciaComponenteResumenEntity {
  @ApiProperty({
    description: 'Identificador único de la competencia (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Nombre de la competencia',
    example: 'Resuelve problemas de cantidad',
  })
  nombre: string;
}

/**
 * @description Entidad de dominio que representa un componente curricular
 */
export class ComponenteCurricularEntity {
  @ApiProperty({
    description: 'Identificador único del componente curricular (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiPropertyOptional({
    description:
      'Identificador del área curricular asociada (UUID); nulo si el componente no reporta a un área del MINEDU',
    example: '123e4567-e89b-12d3-a456-426614174000',
    nullable: true,
  })
  areaCurricularId?: string | null;

  @ApiProperty({
    description: 'Nombre del componente curricular',
    example: 'Robótica y Automatización',
  })
  nombre: string;

  @ApiProperty({
    description: 'Código interno del componente curricular',
    example: 'ROB-01',
  })
  codigo: string;

  @ApiProperty({ description: 'Año escolar desde el que está vigente' })
  anioInicio: number;

  @ApiPropertyOptional({ description: 'Año escolar hasta el que estuvo vigente', nullable: true })
  anioFin: number | null;

  @ApiPropertyOptional({
    description: 'Horas pedagógicas semanales (mayor a 0)',
    example: 4,
    nullable: true,
  })
  horasSemanas?: number | null;

  @ApiPropertyOptional({
    description: 'Descripción detallada del componente curricular',
    example: 'Diseño de soluciones tecnológicas y pensamiento computacional',
    nullable: true,
  })
  descripcion?: string | null;

  @ApiPropertyOptional({
    description: 'Área curricular a la que pertenece el componente',
    type: () => AreaCurricularEntity,
  })
  areaCurricular?: AreaCurricularEntity;

  @ApiProperty({
    description: 'Grados en los que se aplica el componente',
    type: () => [GradoComponenteResumenEntity],
  })
  grados: GradoComponenteResumenEntity[];

  @ApiProperty({
    description:
      'Competencias evaluables, que provienen del área curricular asociada (vacío si no tiene área)',
    type: () => [CompetenciaComponenteResumenEntity],
  })
  competencias: CompetenciaComponenteResumenEntity[];

  constructor(partial?: Partial<ComponenteCurricularEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a ComponenteCurricularEntity
   */
  static fromPrisma(record: PrismaComponenteCurricularWithRelations): ComponenteCurricularEntity {
    const grados = (record.componente_grado ?? [])
      .flatMap((relacion) =>
        relacion.grado ? [{ id: relacion.grado.id, nombre: relacion.grado.nombre }] : [],
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

    const competencias = (record.area_curricular?.competencia ?? []).map((competencia) => ({
      id: competencia.id,
      nombre: competencia.nombre,
    }));

    return new ComponenteCurricularEntity({
      id: record.id,
      areaCurricularId: record.area_curricular_id,
      nombre: record.nombre,
      codigo: record.codigo,
      anioInicio: record.anio_inicio,
      anioFin: record.anio_fin,
      horasSemanas: record.horas_semanas,
      descripcion: record.descripcion,
      areaCurricular: record.area_curricular
        ? AreaCurricularEntity.fromPrisma(record.area_curricular)
        : undefined,
      grados,
      competencias,
    });
  }
}
