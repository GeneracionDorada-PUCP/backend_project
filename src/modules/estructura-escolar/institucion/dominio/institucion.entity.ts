import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { institucion as PrismaInstitucion } from '@prisma/client';

/**
 * @description Entidad de dominio que representa una institución educativa
 */
export class InstitucionEntity {
  @ApiProperty({
    description: 'Identificador único de la institución (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Nombre de la institución educativa',
    example: 'I.E. Sagrado Corazón de Jesús',
  })
  nombre: string;

  @ApiProperty({
    description: 'Código modular asignado por el MINEDU',
    example: '1234567',
  })
  codigoModular: string;

  @ApiPropertyOptional({
    description: 'Dirección física de la institución',
    example: 'Av. Las Palmeras 123, Los Olivos',
    nullable: true,
  })
  direccion?: string | null;

  @ApiPropertyOptional({
    description: 'Teléfono de contacto de la institución',
    example: '014859632',
    nullable: true,
  })
  telefono?: string | null;

  @ApiPropertyOptional({
    description: 'Correo electrónico de contacto de la institución',
    example: 'contacto@colegio.edu.pe',
    nullable: true,
  })
  correo?: string | null;

  constructor(partial?: Partial<InstitucionEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma a la entidad InstitucionEntity
   */
  static fromPrisma(record: PrismaInstitucion): InstitucionEntity {
    return new InstitucionEntity({
      id: record.id,
      nombre: record.nombre,
      codigoModular: record.codigo_modular,
      direccion: record.direccion,
      telefono: record.telefono,
      correo: record.correo,
    });
  }
}
