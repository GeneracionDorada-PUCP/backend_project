import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { estado_horario, horario as PrismaHorario } from '@prisma/client';
import { SeccionGradoAnioEntity } from '../../../../estructura-escolar/secciones-grado-anio/dominio/seccion-grado-anio.entity.js';

export type PrismaHorarioConRelaciones = PrismaHorario & {
  seccion_grado_anio?: Parameters<typeof SeccionGradoAnioEntity.fromPrisma>[0];
  cuenta_usuario?: unknown;
  asignacion_curso?: unknown[];
};

/**
 * @description Horario de una sección tal como lo ven otros módulos (por ejemplo, Académico dentro
 * de un entregable). Es una forma de lectura con los datos de la tabla `horario` y su sección; no
 * tiene las reglas del armado, que viven en `HorarioEntity`. Su JSON es el mismo que producía la
 * entidad anterior de `horarios/horario`, para no cambiar lo que consumen los clientes de la API.
 */
export class HorarioDetalleRespuesta {
  @ApiProperty({
    description: 'Identificador único del horario (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador único (UUID) de la sección grado año',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  seccionGradoAnioId: string;

  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del usuario que aprobó el horario',
    nullable: true,
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  aprobadoPorId?: string | null;

  @ApiProperty({
    description: 'Estado actual del horario',
    enum: estado_horario,
    example: estado_horario.BORRADOR,
  })
  estado: estado_horario;

  @ApiProperty({
    description: 'Fecha de creación del horario',
  })
  fechaCreacion: Date;

  @ApiPropertyOptional({
    description: 'Fecha en la que fue publicado el horario',
    nullable: true,
  })
  fechaPublicacion?: Date | null;

  @ApiProperty({
    description: 'Fecha de última modificación del horario',
  })
  fechaModificacion: Date;

  @ApiPropertyOptional({
    description: 'Detalle de la sección asociada al horario',
    type: () => SeccionGradoAnioEntity,
  })
  seccionGradoAnio?: SeccionGradoAnioEntity;

  constructor(parcial?: Partial<HorarioDetalleRespuesta>) {
    if (parcial) {
      Object.assign(this, parcial);
    }
  }

  /**
   * Convierte un registro de Prisma (con su sección, si viene incluida) en la respuesta.
   */
  static fromPrisma(registro: PrismaHorarioConRelaciones): HorarioDetalleRespuesta {
    return new HorarioDetalleRespuesta({
      id: registro.id,
      seccionGradoAnioId: registro.seccion_grado_anio_id,
      aprobadoPorId: registro.aprobado_por_id,
      estado: registro.estado,
      fechaCreacion: registro.fecha_creacion,
      fechaPublicacion: registro.fecha_publicacion,
      fechaModificacion: registro.fecha_modificacion,
      seccionGradoAnio: registro.seccion_grado_anio
        ? SeccionGradoAnioEntity.fromPrisma(registro.seccion_grado_anio)
        : undefined,
    });
  }
}
