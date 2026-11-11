import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  docente_componente as PrismaDocenteComponente,
} from '@prisma/client';
import { DocenteEntity } from '../../../usuarios/docentes/dominio/docente.entity.js';
import {
  ComponenteCurricularEntity,
  type PrismaComponenteCurricularWithRelations,
} from '../../componentes-curriculares/dominio/componente-curricular.entity.js';

export type PrismaDocenteComponenteWithRelations = PrismaDocenteComponente & {
  docente?: Parameters<typeof DocenteEntity.fromPrisma>[0];
  componente_curricular?: PrismaComponenteCurricularWithRelations;
};

/**
 * @description Entidad de dominio que representa la asociación entre un docente y un componente curricular
 */
export class DocenteComponenteEntity {
  @ApiProperty({
    description: 'Identificador único (UUID) del docente',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  docenteId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del componente curricular',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  componenteCurricularId: string;

  @ApiPropertyOptional({
    description: 'Detalle del docente asociado',
    type: () => DocenteEntity,
  })
  docente?: DocenteEntity;

  @ApiPropertyOptional({
    description: 'Detalle del componente curricular asociado',
    type: () => ComponenteCurricularEntity,
  })
  componenteCurricular?: ComponenteCurricularEntity;

  constructor(partial?: Partial<DocenteComponenteEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a DocenteComponenteEntity
   */
  static fromPrisma(
    record: PrismaDocenteComponenteWithRelations,
  ): DocenteComponenteEntity {
    return new DocenteComponenteEntity({
      docenteId: record.docente_id,
      componenteCurricularId: record.componente_curricular_id,
      docente: record.docente
        ? DocenteEntity.fromPrisma(record.docente)
        : undefined,
      componenteCurricular: record.componente_curricular
        ? ComponenteCurricularEntity.fromPrisma(record.componente_curricular)
        : undefined,
    });
  }
}
