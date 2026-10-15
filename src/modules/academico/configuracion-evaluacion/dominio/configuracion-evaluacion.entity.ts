import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { condicion_nivel_logro, tipo_registro } from './configuracion-evaluacion.types.js';

/**
 * @description Rango de notas que la institución asignó a un nivel de logro
 */
export class EquivalenciaNivelLogroEntity {
  @ApiProperty({
    description: 'Identificador único del nivel de logro (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  nivelLogroId: string;

  @ApiProperty({ description: 'Nombre del nivel de logro', example: 'AD' })
  nivel: string;

  @ApiProperty({ description: 'Nota mínima del rango (incluida)', example: 18 })
  valorMinimo: number;

  @ApiProperty({ description: 'Nota máxima del rango (incluida)', example: 20 })
  valorMaximo: number;

  @ApiProperty({
    description: 'Condición académica del nivel',
    enum: condicion_nivel_logro,
    example: condicion_nivel_logro.APROBADO,
  })
  condicion: condicion_nivel_logro;

  constructor(partial?: Partial<EquivalenciaNivelLogroEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}

/**
 * @description Régimen de calificación de un año escolar: es único para todos los grados
 */
export class ConfiguracionEvaluacionEntity {
  @ApiPropertyOptional({
    description: 'Identificador único de la configuración (UUID); nulo si aún no se configuró',
    nullable: true,
  })
  id: string | null;

  @ApiProperty({
    description: 'Identificador del año escolar al que aplica (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  anioEscolarId: string;

  @ApiProperty({ description: 'Año lectivo', example: 2027 })
  anio: number;

  @ApiProperty({
    description: 'Indica si el año escolar ya tiene un régimen de calificación guardado',
  })
  configurada: boolean;

  @ApiPropertyOptional({
    description: 'Régimen de calificación elegido',
    enum: tipo_registro,
    nullable: true,
  })
  tipoRegistro: tipo_registro | null;

  @ApiPropertyOptional({
    description: 'Último paso del asistente de configuración que se completó',
    nullable: true,
  })
  idStep: number | null;

  @ApiPropertyOptional({
    description: 'Nota mínima de la escala (solo en régimen cuantitativo)',
    nullable: true,
  })
  valorMinimo: number | null;

  @ApiPropertyOptional({
    description: 'Nota máxima de la escala (solo en régimen cuantitativo)',
    nullable: true,
  })
  valorMaximo: number | null;

  @ApiPropertyOptional({
    description: 'Nota mínima aprobatoria que resulta de la tabla (solo en régimen cuantitativo)',
    nullable: true,
  })
  notaMinimaAprobatoria: number | null;

  @ApiProperty({
    description: 'Tabla de equivalencias; vacía si el régimen es cualitativo',
    type: () => [EquivalenciaNivelLogroEntity],
  })
  equivalencias: EquivalenciaNivelLogroEntity[];

  @ApiProperty({
    description:
      'Indica si el régimen ya no se puede modificar porque hay notas registradas o actas cerradas',
  })
  bloqueado: boolean;

  @ApiProperty({
    description: 'Motivos por los que el régimen está bloqueado',
    type: [String],
  })
  motivosBloqueo: string[];

  constructor(partial?: Partial<ConfiguracionEvaluacionEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
