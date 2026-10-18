import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  componente_curricular as PrismaComponenteCurricular,
  area_curricular as PrismaAreaCurricular,
} from '@prisma/client';
import { AreaCurricularEntity } from '../../areas-curriculares/dominio/area-curricular.entity.js';

export type PrismaComponenteCurricularWithRelations = PrismaComponenteCurricular & {
  area_curricular?: PrismaAreaCurricular | null;
};

/**
 * @description Entidad de dominio que representa un componente curricular
 */
export class ComponenteCurricularEntity {
  @ApiProperty({
    description: 'Identificador único del componente curricular (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador del área curricular asociada (UUID); nulo si aún no se asignó',
    example: '123e4567-e89b-12d3-a456-426614174000',
    nullable: true,
  })
  areaCurricularId: string | null;

  @ApiProperty({
    description: 'Nombre del componente curricular',
    example: 'Álgebra y Trigonometría',
  })
  nombre: string;

  @ApiProperty({
    description: 'Código del componente curricular',
    example: 'MAT-ALG',
  })
  codigo: string;

  @ApiProperty({
    description: 'Horas pedagógicas semanales (mayor a 0); nulo si aún no se definieron',
    example: 4,
    nullable: true,
  })
  horasSemanas: number | null;

  @ApiPropertyOptional({
    description: 'Descripción detallada del componente curricular',
    example: 'Estudio de estructuras algebraicas y razones trigonométricas',
    nullable: true,
  })
  descripcion?: string | null;

  @ApiPropertyOptional({
    description: 'Área curricular a la que pertenece el componente',
    type: () => AreaCurricularEntity,
  })
  areaCurricular?: AreaCurricularEntity;

  constructor(partial?: Partial<ComponenteCurricularEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a ComponenteCurricularEntity
   */
  static fromPrisma(record: PrismaComponenteCurricularWithRelations): ComponenteCurricularEntity {
    return new ComponenteCurricularEntity({
      id: record.id,
      areaCurricularId: record.area_curricular_id,
      nombre: record.nombre,
      codigo: record.codigo,
      horasSemanas: record.horas_semanas,
      descripcion: record.descripcion,
      areaCurricular: record.area_curricular
        ? AreaCurricularEntity.fromPrisma(record.area_curricular)
        : undefined,
    });
  }
}
