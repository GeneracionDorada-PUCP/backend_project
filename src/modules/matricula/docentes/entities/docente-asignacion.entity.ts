import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Información del componente curricular (asignatura/especialidad) asignado
 */
export class ComponenteCurricularAsignacionEntity {
  @ApiProperty({ description: 'ID del componente curricular (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la materia o componente curricular' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Código o descripción resumida del componente',
    nullable: true,
  })
  codigo?: string | null;

  @ApiPropertyOptional({
    description: 'Horas pedagógicas semanales de la materia',
    nullable: true,
    example: 4,
  })
  horasSemanas?: number | null;
}

/**
 * @description Información del horario escolar asociado a la asignación
 */
export class HorarioAsignacionEntity {
  @ApiProperty({ description: 'ID del horario (UUID)' })
  id: string;

  @ApiProperty({ description: 'Estado del horario', example: 'Publicado' })
  estado: string;

  @ApiPropertyOptional({
    description: 'Fecha en que se publicó el horario',
    nullable: true,
  })
  fechaPublicacion?: Date | null;
}

/**
 * @description Información de la sección donde se imparte el curso
 */
export class SeccionAsignacionEntity {
  @ApiProperty({ description: 'ID de la sección grado año (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección', example: 'Sección B' })
  nombre: string;

  @ApiProperty({ description: 'Aforo de la sección', example: 30 })
  aforo: number;
}

/**
 * @description Información del grado escolar
 */
export class GradoAsignacionEntity {
  @ApiProperty({ description: 'ID del grado (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre del grado', example: '3° Secundaria' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Nivel educativo del grado',
    example: 'Secundaria',
    nullable: true,
  })
  nivel?: string | null;
}

/**
 * @description Información del año escolar
 */
export class AnioEscolarAsignacionEntity {
  @ApiProperty({ description: 'ID del año escolar (UUID)' })
  id: string;

  @ApiProperty({ description: 'Año numérico', example: 2026 })
  anio: number;

  @ApiProperty({ description: 'Estado del año escolar', example: 'activo' })
  estado: string;
}

/**
 * @description Bloque horario específico de la asignación
 */
export class BloqueHorarioAsignacionEntity {
  @ApiProperty({ description: 'ID del bloque horario (UUID)' })
  id: string;

  @ApiProperty({ description: 'Hora de inicio de la clase' })
  horaInicio: Date;

  @ApiProperty({ description: 'Hora de finalización de la clase' })
  horaFin: Date;
}

export interface PrismaAsignacionCursoInput {
  id: string;
  componente_curricular: {
    id: string;
    descripcion?: string | null;
    horas_semanas?: number | null;
    area_curricular?: {
      id: string;
      nombre: string;
    } | null;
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
    };
  };
  bloque_horario?: Array<{
    id: string;
    hora_inicio: Date;
    hora_fin: Date;
  }>;
}

/**
 * @description Entidad de respuesta para la carga lectiva / asignación de cursos de un docente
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
    const comp = record.componente_curricular;
    const nombreComp = comp.area_curricular
      ? comp.area_curricular.nombre
      : (comp.descripcion ?? 'Componente Curricular');
    const codigoComp = comp.descripcion ?? comp.id.slice(0, 8);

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
      horaInicio: b.hora_inicio,
      horaFin: b.hora_fin,
    }));

    return new DocenteAsignacionEntity({
      asignacionId: record.id,
      componenteCurricular: {
        id: comp.id,
        nombre: nombreComp,
        codigo: codigoComp,
        horasSemanas: comp.horas_semanas ?? null,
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
