import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  componente_grado as PrismaComponenteGrado,
} from '@prisma/client';
import {
  ComponenteCurricularEntity,
  type PrismaComponenteCurricularWithRelations,
} from '../../componentes-curriculares/dominio/componente-curricular.entity.js';
import { GradoEntity, type PrismaGradoWithRelations } from '../../grados/dominio/grado.entity.js';

export type PrismaComponenteGradoWithRelations = PrismaComponenteGrado & {
  componente_curricular?: PrismaComponenteCurricularWithRelations;
  grado?: PrismaGradoWithRelations;
};

/**
 * @description Entidad de dominio que representa la asociación entre un componente curricular y un grado escolar
 */
export class ComponenteGradoEntity {
  @ApiProperty({
    description: 'Identificador único (UUID) del componente curricular',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  componenteCurricularId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del grado escolar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  gradoId: string;

  @ApiPropertyOptional({
    description: 'Detalle del componente curricular asociado',
    type: () => ComponenteCurricularEntity,
  })
  componenteCurricular?: ComponenteCurricularEntity;

  @ApiPropertyOptional({
    description: 'Detalle del grado escolar asociado',
    type: () => GradoEntity,
  })
  grado?: GradoEntity;

  constructor(partial?: Partial<ComponenteGradoEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a ComponenteGradoEntity
   */
  static fromPrisma(
    record: PrismaComponenteGradoWithRelations,
  ): ComponenteGradoEntity {
    return new ComponenteGradoEntity({
      componenteCurricularId: record.componente_curricular_id,
      gradoId: record.grado_id,
      componenteCurricular: record.componente_curricular
        ? ComponenteCurricularEntity.fromPrisma(record.componente_curricular)
        : undefined,
      grado: record.grado
        ? GradoEntity.fromPrisma(record.grado)
        : undefined,
    });
  }
}
