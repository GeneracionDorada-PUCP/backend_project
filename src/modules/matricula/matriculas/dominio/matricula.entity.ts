import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { estado_anio_escolar, estado_matricula, Prisma } from '@prisma/client';
import { AnioEscolarResumenEntity } from './anio-escolar-resumen.entity.js';
import { calcularEtapaContinuidad } from './etapa-continuidad.js';
import { EstudianteMatriculaEntity } from './estudiante-matricula.entity.js';
import { EtapaContinuidad } from './matricula.types.js';
import { ObligacionPagoResumenEntity } from './obligacion-pago-resumen.entity.js';
import { SeccionMatriculaEntity } from './seccion-matricula.entity.js';

/**
 * @description Relaciones que se cargan para construir una MatriculaEntity.
 * Incluye la ficha complementaria del estudiante y un conteo de obligaciones de pago
 * para calcular la etapa de continuidad.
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
      ficha_complementaria: { select: { fecha_modificacion: true } },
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
  obligacion_pago: {
    select: { id: true },
    where: { tipo_pago: { in: ['MATRICULA', 'PENSION'] } },
  },
  resultado_promocion: { select: { resultado: true } },
} as const satisfies Prisma.matriculaInclude;

export const MATRICULA_INCLUDE_CON_OBLIGACIONES = {
  anio_escolar: { select: { id: true, anio: true, activo: true } },
  seccion_grado_anio: {
    select: { id: true, nombre: true, grado: { select: { id: true, nombre: true } } },
  },
  estudiante: {
    select: {
      id: true,
      codigo_estudiante: true,
      ficha_complementaria: { select: { fecha_modificacion: true } },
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
  obligacion_pago: {
    where: { tipo_pago: { in: ['MATRICULA', 'PENSION'] } },
    orderBy: [{ fecha_limite_pago: 'asc' }, { numero_cuota: 'asc' }],
  },
  resultado_promocion: { select: { resultado: true } },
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

  @ApiPropertyOptional({
    description:
      'Etapa de continuidad (solo matrículas PENDIENTE en años POR_ABRIR). ' +
      'null cuando no aplica.',
    enum: EtapaContinuidad,
    nullable: true,
  })
  etapa_continuidad?: EtapaContinuidad | null;

  @ApiPropertyOptional({
    description:
      'Etapa de continuidad (alias camelCase). ' +
      'null cuando no aplica.',
    enum: EtapaContinuidad,
    nullable: true,
  })
  etapaContinuidad?: EtapaContinuidad | null;

  constructor(partial?: Partial<MatriculaEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma (con MATRICULA_INCLUDE o MATRICULA_INCLUDE_CON_OBLIGACIONES) a la entidad.
   */
  static fromPrisma(
    registro: PrismaMatriculaBase | PrismaMatriculaConObligaciones,
  ): MatriculaEntity {
    const tieneObligacionesCompletas =
      registro.obligacion_pago.length > 0 &&
      'monto_total' in (registro.obligacion_pago[0] as object);

    const obligaciones = tieneObligacionesCompletas
      ? (registro.obligacion_pago as PrismaMatriculaConObligaciones['obligacion_pago']).map((o) =>
          ObligacionPagoResumenEntity.fromPrisma(o),
        )
      : undefined;

    return MatriculaEntity.mapear(registro, obligaciones);
  }

  /**
   * Mapea un registro Prisma con MATRICULA_INCLUDE_CON_OBLIGACIONES a la entidad.
   */
  static fromPrismaConObligaciones(registro: PrismaMatriculaConObligaciones): MatriculaEntity {
    const obligaciones = registro.obligacion_pago.map((o) =>
      ObligacionPagoResumenEntity.fromPrisma(o),
    );
    return MatriculaEntity.mapear(registro, obligaciones);
  }

  /**
   * Función de mapeo compartida.
   * @param registro registro de Prisma (cualquier variante del include)
   * @param obligaciones entidades de obligación ya mapeadas, o undefined si no aplica
   */
  private static mapear(
    registro: PrismaMatriculaBase | PrismaMatriculaConObligaciones,
    obligaciones: ObligacionPagoResumenEntity[] | undefined,
  ): MatriculaEntity {
    const seccion = registro.seccion_grado_anio;
    const persona = registro.estudiante.persona;

    // Cantidad de obligaciones (array de { id } en MATRICULA_INCLUDE; objetos completos en CON_OBLIGACIONES)
    const cantidadObligaciones = registro.obligacion_pago.length;

    // Etapa de continuidad: solo para matrículas PENDIENTE en años POR_ABRIR
    const esPorAbrir = registro.anio_escolar.activo === estado_anio_escolar.POR_ABRIR;
    const esPendiente = registro.estado === estado_matricula.PENDIENTE;
    let etapaContinuidad: EtapaContinuidad | null = null;

    if (esPorAbrir && esPendiente) {
      const fichaModificacion =
        registro.estudiante.ficha_complementaria?.fecha_modificacion ?? null;
      etapaContinuidad = calcularEtapaContinuidad({
        estado: registro.estado,
        fechaConformidad: registro.fecha_conformidad,
        cantidadObligaciones,
        fechaRegistroMatricula: registro.fecha_registro,
        fichaFechaModificacion: fichaModificacion,
      });
    }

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
      etapa_continuidad: etapaContinuidad,
      etapaContinuidad,
    });
  }
}
