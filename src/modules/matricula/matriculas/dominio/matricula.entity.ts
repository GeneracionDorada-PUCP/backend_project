import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { estado_matricula, Prisma } from '@prisma/client';
import { AnioEscolarResumenEntity } from './anio-escolar-resumen.entity.js';
import { EstudianteMatriculaEntity } from './estudiante-matricula.entity.js';
import { ObligacionPagoResumenEntity } from './obligacion-pago-resumen.entity.js';
import { SeccionMatriculaEntity } from './seccion-matricula.entity.js';

/**
 * @description Relaciones que se cargan para construir una MatriculaEntity
 */
export const MATRICULA_INCLUDE = {
  anio_escolar: { select: { id: true, anio: true, activo: true } },
  seccion_grado_anio: {
    select: { id: true, nombre: true, grado: { select: { id: true, nombre: true } } },
  },
  estudiante: {
    select: {
      id: true,
      codigo_estudiante: true,
      persona: {
        select: {
          nombres: true,
          apellido_paterno: true,
          apellido_materno: true,
          dni: true,
        },
      },
    },
  },
  resultado_promocion: { select: { resultado: true } },
} as const satisfies Prisma.matriculaInclude;

export const MATRICULA_INCLUDE_CON_OBLIGACIONES = {
  ...MATRICULA_INCLUDE,
  obligacion_pago: {
    where: { tipo_pago: { in: ['MATRICULA', 'PENSION'] } },
    orderBy: [{ fecha_limite_pago: 'asc' }, { numero_cuota: 'asc' }],
  },
} as const satisfies Prisma.matriculaInclude;

type PrismaMatriculaBase = Prisma.matriculaGetPayload<{ include: typeof MATRICULA_INCLUDE }>;
type PrismaMatriculaConObligaciones = Prisma.matriculaGetPayload<{
  include: typeof MATRICULA_INCLUDE_CON_OBLIGACIONES;
}>;

/**
 * @description Matrícula de un estudiante en un año escolar
 */
export class MatriculaEntity {
  @ApiProperty({ description: 'ID de la matrícula (UUID)' })
  id: string;

  @ApiProperty({ type: AnioEscolarResumenEntity })
  anioEscolar: AnioEscolarResumenEntity;

  @ApiPropertyOptional({ type: SeccionMatriculaEntity, nullable: true })
  seccion: SeccionMatriculaEntity | null;

  @ApiProperty({ type: EstudianteMatriculaEntity })
  estudiante: EstudianteMatriculaEntity;

  @ApiProperty({ description: 'Porcentaje de descuento (0 a 100)', example: 10 })
  porcentajeDescuento: number;

  @ApiProperty({ description: 'Monto neto del derecho de matrícula', example: 315 })
  montoTotal: number;

  @ApiProperty({
    description: 'Estado: PENDIENTE (por pagar), CONFIRMADA (matriculado/pagado) o ANULADA',
    enum: estado_matricula,
  })
  estado: estado_matricula;

  @ApiProperty({ description: 'Fecha de registro de la matrícula' })
  fechaRegistro: Date;

  @ApiPropertyOptional({
    description: 'Fecha en que el apoderado dio conformidad a los datos (AD-H05)',
    nullable: true,
  })
  fechaConformidad: Date | null;

  @ApiPropertyOptional({
    description: 'Resultado de promoción registrado para esta matrícula',
    nullable: true,
    example: 'PROMOVIDO',
  })
  resultadoPromocion: string | null;

  @ApiPropertyOptional({ type: [ObligacionPagoResumenEntity] })
  obligaciones?: ObligacionPagoResumenEntity[];

  constructor(partial?: Partial<MatriculaEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro de Prisma (con sus relaciones) a la entidad de salida
   */
  static fromPrisma(
    registro: PrismaMatriculaBase | PrismaMatriculaConObligaciones,
  ): MatriculaEntity {
    const seccion = registro.seccion_grado_anio;
    const persona = registro.estudiante.persona;
    const obligaciones =
      'obligacion_pago' in registro
        ? registro.obligacion_pago.map((o) => ObligacionPagoResumenEntity.fromPrisma(o))
        : undefined;

    return new MatriculaEntity({
      id: registro.id,
      anioEscolar: {
        id: registro.anio_escolar.id,
        anio: registro.anio_escolar.anio,
        estado: registro.anio_escolar.activo,
      },
      seccion: seccion
        ? {
            id: seccion.id,
            nombre: seccion.nombre,
            gradoId: seccion.grado.id,
            gradoNombre: seccion.grado.nombre,
          }
        : null,
      estudiante: {
        id: registro.estudiante.id,
        codigoEstudiante: registro.estudiante.codigo_estudiante,
        nombres: persona.nombres,
        apellidoPaterno: persona.apellido_paterno,
        apellidoMaterno: persona.apellido_materno,
        dni: persona.dni,
      },
      porcentajeDescuento: Number(registro.porcentaje_descuento),
      montoTotal: Number(registro.monto_total),
      estado: registro.estado,
      fechaRegistro: registro.fecha_registro,
      fechaConformidad: registro.fecha_conformidad,
      resultadoPromocion: registro.resultado_promocion?.resultado ?? null,
      obligaciones,
    });
  }
}
