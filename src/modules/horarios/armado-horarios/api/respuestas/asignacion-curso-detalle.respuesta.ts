import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { asignacion_curso as PrismaAsignacionCurso } from '@prisma/client';
import { ComponenteCurricularEntity } from '../../../../estructura-escolar/componentes-curriculares/dominio/componente-curricular.entity.js';
import { DocenteEntity } from '../../../../usuarios/docentes/dominio/docente.entity.js';
import {
  HorarioDetalleRespuesta,
  type PrismaHorarioConRelaciones,
} from './horario-detalle.respuesta.js';

export type PrismaAsignacionCursoConRelaciones = PrismaAsignacionCurso & {
  docente_componente?: {
    docente?: Parameters<typeof DocenteEntity.fromPrisma>[0];
    componente_curricular?: Parameters<typeof ComponenteCurricularEntity.fromPrisma>[0];
  } | null;
  horario?: PrismaHorarioConRelaciones;
};

/**
 * @description Asignación de un curso a un docente en un horario, tal como la ven otros módulos
 * (por ejemplo, Académico dentro de un entregable). Es una forma de lectura con los datos de la
 * tabla `asignacion_curso` y sus relaciones; no tiene las reglas del armado, que viven en
 * `AsignacionCursoEntity`. Su JSON es el mismo que producía la entidad anterior de
 * `horarios/asignaciones-curso`, para no cambiar lo que consumen los clientes de la API.
 */
export class AsignacionCursoDetalleRespuesta {
  @ApiProperty({
    description: 'Identificador único de la asignación de curso (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del horario escolar asociado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  horarioId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del docente asignado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  docenteId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del componente curricular asignado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  componenteCurricularId: string;

  @ApiPropertyOptional({
    description: 'Detalle del docente asignado',
    type: () => DocenteEntity,
  })
  docente?: DocenteEntity;

  @ApiPropertyOptional({
    description: 'Detalle del componente curricular asignado',
    type: () => ComponenteCurricularEntity,
  })
  componenteCurricular?: ComponenteCurricularEntity;

  @ApiPropertyOptional({
    description: 'Detalle del horario escolar asociado',
    type: () => HorarioDetalleRespuesta,
  })
  horario?: HorarioDetalleRespuesta;

  constructor(parcial?: Partial<AsignacionCursoDetalleRespuesta>) {
    if (parcial) {
      Object.assign(this, parcial);
    }
  }

  /**
   * Convierte un registro de Prisma (con docente, curso y horario, si vienen incluidos) en la
   * respuesta.
   */
  static fromPrisma(registro: PrismaAsignacionCursoConRelaciones): AsignacionCursoDetalleRespuesta {
    return new AsignacionCursoDetalleRespuesta({
      id: registro.id,
      horarioId: registro.horario_id,
      docenteId: registro.docente_id,
      componenteCurricularId: registro.componente_curricular_id,
      docente: registro.docente_componente?.docente
        ? DocenteEntity.fromPrisma(registro.docente_componente.docente)
        : undefined,
      componenteCurricular: registro.docente_componente?.componente_curricular
        ? ComponenteCurricularEntity.fromPrisma(registro.docente_componente.componente_curricular)
        : undefined,
      horario: registro.horario ? HorarioDetalleRespuesta.fromPrisma(registro.horario) : undefined,
    });
  }
}
