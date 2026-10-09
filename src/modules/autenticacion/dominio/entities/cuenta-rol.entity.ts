import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  cuenta_rol as PrismaCuentaRol,
  rol as PrismaRol,
} from '@prisma/client';
import { RolEntity } from './rol.entity.js';

export type PrismaCuentaRolWithRelations = PrismaCuentaRol & {
  rol?: PrismaRol | null;
};

/**
 * @description Entidad de dominio que representa la asignación M:N cuenta ↔ rol
 */
export class CuentaRolEntity {
  @ApiProperty({
    description: 'ID de la cuenta de usuario (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  cuentaUsuarioId: string;

  @ApiProperty({
    description: 'ID del rol (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  rolId: string;

  @ApiPropertyOptional({
    description: 'Detalle del rol asignado',
    type: () => RolEntity,
  })
  rol?: RolEntity;

  constructor(partial?: Partial<CuentaRolEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a CuentaRolEntity
   */
  static fromPrisma(record: PrismaCuentaRolWithRelations): CuentaRolEntity {
    return new CuentaRolEntity({
      cuentaUsuarioId: record.cuenta_usuario_id,
      rolId: record.rol_id,
      rol: record.rol ? RolEntity.fromPrisma(record.rol) : undefined,
    });
  }
}
