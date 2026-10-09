import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  cuenta_usuario as PrismaCuentaUsuario,
  estado_cuenta,
  persona as PrismaPersona,
} from '@prisma/client';
import {
  CuentaRolEntity,
  PrismaCuentaRolWithRelations,
} from './cuenta-rol.entity.js';

export type PrismaCuentaUsuarioWithRelations = PrismaCuentaUsuario & {
  persona?: PrismaPersona | null;
  cuenta_rol?: PrismaCuentaRolWithRelations[];
};

/**
 * @description Entidad de dominio que representa una cuenta de acceso al sistema.
 * No expone contrasena_hash.
 */
export class CuentaUsuarioEntity {
  @ApiProperty({
    description: 'Identificador único de la cuenta (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'ID de la persona asociada (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  personaId: string;

  @ApiProperty({
    description: 'Correo de acceso único',
    example: 'docente@colegio.edu.pe',
  })
  correoAcceso: string;

  @ApiProperty({
    description: 'Estado de la cuenta',
    enum: estado_cuenta,
    example: estado_cuenta.ACTIVA,
  })
  estado: estado_cuenta;

  @ApiProperty({ description: 'Indica si el correo fue confirmado' })
  correoConfirmado: boolean;

  @ApiPropertyOptional({
    description: 'Fecha y hora del último acceso exitoso',
    nullable: true,
  })
  ultimoAcceso?: Date | null;

  @ApiProperty({ description: 'Cantidad de intentos fallidos consecutivos' })
  intentosFallidos: number;

  @ApiPropertyOptional({
    description: 'Fecha y hora hasta la cual la cuenta está bloqueada',
    nullable: true,
  })
  bloqueadoHasta?: Date | null;

  @ApiProperty({ description: 'Fecha de creación de la cuenta' })
  fechaCreacion: Date;

  @ApiProperty({ description: 'Fecha de última modificación de la cuenta' })
  fechaModificacion: Date;

  @ApiPropertyOptional({
    description: 'Roles asignados a la cuenta',
    type: () => [CuentaRolEntity],
  })
  cuentaRoles?: CuentaRolEntity[];

  constructor(partial?: Partial<CuentaUsuarioEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a CuentaUsuarioEntity (omite contrasena_hash)
   */
  static fromPrisma(
    record: PrismaCuentaUsuarioWithRelations,
  ): CuentaUsuarioEntity {
    return new CuentaUsuarioEntity({
      id: record.id,
      personaId: record.persona_id,
      correoAcceso: record.correo_acceso,
      estado: record.estado,
      correoConfirmado: record.correo_confirmado,
      ultimoAcceso: record.ultimo_acceso,
      intentosFallidos: record.intentos_fallidos,
      bloqueadoHasta: record.bloqueado_hasta,
      fechaCreacion: record.fecha_creacion,
      fechaModificacion: record.fecha_modificacion,
      cuentaRoles: record.cuenta_rol?.map((cr) =>
        CuentaRolEntity.fromPrisma(cr),
      ),
    });
  }
}
