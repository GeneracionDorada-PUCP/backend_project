import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { rol as PrismaRol } from '@prisma/client';

/**
 * @description Entidad de dominio que representa un rol del sistema
 */
export class RolEntity {
  @ApiProperty({
    description: 'Identificador único del rol (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({ description: 'Nombre único del rol', example: 'Docente' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Descripción del rol',
    nullable: true,
  })
  descripcion?: string | null;

  @ApiProperty({
    description: 'Indica si es un rol predefinido del sistema',
    example: true,
  })
  esSistema: boolean;

  constructor(partial?: Partial<RolEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a RolEntity
   */
  static fromPrisma(record: PrismaRol): RolEntity {
    return new RolEntity({
      id: record.id,
      nombre: record.nombre,
      descripcion: record.descripcion,
      esSistema: record.es_sistema,
    });
  }
}
