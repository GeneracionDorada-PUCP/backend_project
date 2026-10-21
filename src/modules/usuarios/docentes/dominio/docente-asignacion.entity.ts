import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ComponenteCurricularAsignacionEntity } from './componente-curricular-asignacion.entity.js';
import { HorarioAsignacionEntity } from './horario-asignacion.entity.js';
import { SeccionAsignacionEntity } from './seccion-asignacion.entity.js';
import { GradoAsignacionEntity } from './grado-asignacion.entity.js';
import { AnioEscolarAsignacionEntity } from './anio-escolar-asignacion.entity.js';
import { BloqueHorarioAsignacionEntity } from './bloque-horario-asignacion.entity.js';

export interface PrismaAsignacionCursoInput {
  id: string;
  docente_componente: {
    componente_curricular: {
      id: string;
      nombre: string;
      codigo: string;
      horas_semanas: number | null;
      area_curricular?: {
        id: string;
        nombre: string;
      } | null;
    };
  };
  horario: {
    id: string;
    estado: string;
    fecha_publicacion?: Date | null;
    seccion_grado_anio: {
      id: string;
      nombre: string;
      aforo: number;
      grado: {
        id: string;
        nombre: string;
      };
      anio_escolar: {
        id: string;
        anio: number;
        activo: string;
      };
      matricula?: Array<{ id: string }>;
    };
  };
  bloque_horario?: Array<{
    id: string;
    franja_horaria: {
      hora_inicio: Date;
      hora_fin: Date;
    };
  }>;
}

/**
 * @fileoverview Entidad de dominio para la carga lectiva / asignación de cursos de un docente.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Modela la información de asignación de cursos, áreas curriculares, grados, secciones y aforo para un docente.
 */
export class DocenteAsignacionEntity {
  @ApiProperty({ description: 'ID de la asignación de curso (UUID)' })
  asignacionId: string;

  @ApiProperty({
    description: 'Componente curricular o especialidad asignada',
    type: ComponenteCurricularAsignacionEntity,
  })
  componenteCurricular: ComponenteCurricularAsignacionEntity;

  @ApiProperty({
    description: 'Horario escolar asociado a la clase',
    type: HorarioAsignacionEntity,
  })
  horario: HorarioAsignacionEntity;

  @ApiProperty({
    description: 'Sección donde se dicta el curso',
    type: SeccionAsignacionEntity,
  })
  seccion: SeccionAsignacionEntity;

  @ApiProperty({
    description: 'Grado escolar de la sección',
    type: GradoAsignacionEntity,
  })
  grado: GradoAsignacionEntity;

  @ApiProperty({
    description: 'Año escolar correspondiente',
    type: AnioEscolarAsignacionEntity,
  })
  anioEscolar: AnioEscolarAsignacionEntity;

  @ApiPropertyOptional({
    description: 'Bloques y franjas horarias configuradas',
    type: [BloqueHorarioAsignacionEntity],
  })
  bloquesHorarios?: BloqueHorarioAsignacionEntity[];

  @ApiPropertyOptional({
    description: 'Área curricular a la que pertenece el componente/curso',
    example: 'Matemática',
  })
  areaCurricular?: string;

  @ApiPropertyOptional({
    description: 'Cantidad de estudiantes matriculados en la sección asignada',
    example: 25,
  })
  estudiantesMatriculados?: number;

  constructor(partial?: Partial<DocenteAsignacionEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma a la entidad DocenteAsignacionEntity
   * @param record Registro de asignacion_curso con sus relaciones anidadas
   * @returns Instancia de DocenteAsignacionEntity
   */
  static fromPrisma(record: PrismaAsignacionCursoInput): DocenteAsignacionEntity {
    const comp = record.docente_componente.componente_curricular;

    const seccionObj = record.horario.seccion_grado_anio;
    const nombreGrado = seccionObj.grado.nombre;
    const lower = nombreGrado.toLowerCase();
    const nivel = lower.includes('secundaria')
      ? 'Secundaria'
      : lower.includes('primaria')
        ? 'Primaria'
        : lower.includes('inicial')
          ? 'Inicial'
          : null;

    const bloques = (record.bloque_horario ?? []).map((b) => ({
      id: b.id,
      horaInicio: b.franja_horaria.hora_inicio,
      horaFin: b.franja_horaria.hora_fin,
    }));

    return new DocenteAsignacionEntity({
      asignacionId: record.id,
      areaCurricular: comp.area_curricular?.nombre ?? undefined,
      estudiantesMatriculados: seccionObj.matricula?.length ?? 0,
      componenteCurricular: {
        id: comp.id,
        nombre: comp.nombre,
        codigo: comp.codigo,
        horasSemanas: comp.horas_semanas,
      },
      horario: {
        id: record.horario.id,
        estado: record.horario.estado,
        fechaPublicacion: record.horario.fecha_publicacion ?? null,
      },
      seccion: {
        id: seccionObj.id,
        nombre: seccionObj.nombre,
        aforo: seccionObj.aforo,
      },
      grado: {
        id: seccionObj.grado.id,
        nombre: seccionObj.grado.nombre,
        nivel,
      },
      anioEscolar: {
        id: seccionObj.anio_escolar.id,
        anio: seccionObj.anio_escolar.anio,
        estado: seccionObj.anio_escolar.activo,
      },
      bloquesHorarios: bloques,
    });
  }
}
