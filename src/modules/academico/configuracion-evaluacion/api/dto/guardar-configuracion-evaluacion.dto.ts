import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  IsNumber,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  DatosGuardarConfiguracionEvaluacion,
  NOTA_MAXIMA_ESCALA,
  NOTA_MINIMA_ESCALA,
  PASO_MAXIMO_ASISTENTE,
  RangoEquivalencia,
  tipo_registro,
} from '../../dominio/configuracion-evaluacion.types.js';

export class RangoEquivalenciaDto implements RangoEquivalencia {
  @ApiProperty({
    description: 'Identificador (UUID) del nivel de logro (AD, A, B o C)',
    example: '123e4567-e89b-42d3-a456-426614174000',
  })
  @IsUUID('all', { message: 'El nivel de logro debe ser un identificador UUID válido' })
  nivelLogroId!: string;

  @ApiProperty({
    description: 'Nota mínima del rango (incluida)',
    minimum: NOTA_MINIMA_ESCALA,
    maximum: NOTA_MAXIMA_ESCALA,
    example: 18,
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'La nota mínima debe tener como máximo dos decimales' },
  )
  @Min(NOTA_MINIMA_ESCALA, { message: `La nota mínima no puede ser menor a ${NOTA_MINIMA_ESCALA}` })
  @Max(NOTA_MAXIMA_ESCALA, { message: `La nota mínima no puede ser mayor a ${NOTA_MAXIMA_ESCALA}` })
  valorMinimo!: number;

  @ApiProperty({
    description: 'Nota máxima del rango (incluida)',
    minimum: NOTA_MINIMA_ESCALA,
    maximum: NOTA_MAXIMA_ESCALA,
    example: 20,
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'La nota máxima debe tener como máximo dos decimales' },
  )
  @Min(NOTA_MINIMA_ESCALA, { message: `La nota máxima no puede ser menor a ${NOTA_MINIMA_ESCALA}` })
  @Max(NOTA_MAXIMA_ESCALA, { message: `La nota máxima no puede ser mayor a ${NOTA_MAXIMA_ESCALA}` })
  valorMaximo!: number;
}

export class GuardarConfiguracionEvaluacionDto implements DatosGuardarConfiguracionEvaluacion {
  @ApiProperty({
    description: 'Régimen de calificación para todos los grados del año escolar',
    enum: tipo_registro,
    example: tipo_registro.CUANTITATIVO,
  })
  @IsEnum(tipo_registro, {
    message: 'El régimen debe ser CUANTITATIVO o CUALITATIVO',
  })
  tipoRegistro!: tipo_registro;

  @ApiPropertyOptional({
    description:
      'Tabla de equivalencias entre la nota vigesimal y los niveles de logro; obligatoria si el régimen es CUANTITATIVO e ignorada si es CUALITATIVO',
    type: () => [RangoEquivalenciaDto],
  })
  @ValidateIf(
    (o: GuardarConfiguracionEvaluacionDto) => o.tipoRegistro === tipo_registro.CUANTITATIVO,
  )
  @IsArray({ message: 'Debe enviar la tabla de equivalencias del régimen cuantitativo' })
  @ValidateNested({ each: true })
  @Type(() => RangoEquivalenciaDto)
  equivalencias?: RangoEquivalenciaDto[];

  @ApiPropertyOptional({
    description: 'Último paso del asistente de configuración que se completó',
    minimum: 1,
    maximum: PASO_MAXIMO_ASISTENTE,
  })
  @IsOptional()
  @IsInt({ message: 'El paso debe ser un número entero' })
  @Min(1, { message: 'El paso debe ser como mínimo 1' })
  @Max(PASO_MAXIMO_ASISTENTE, {
    message: `El paso debe ser como máximo ${PASO_MAXIMO_ASISTENTE}`,
  })
  idStep?: number;
}
