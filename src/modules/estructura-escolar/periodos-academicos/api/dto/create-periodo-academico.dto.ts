import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  DatosRegistroPeriodoAcademico,
  estado_periodo,
} from '../../dominio/periodo-academico.types.js';

export class CreatePeriodoAcademicoDto
  implements DatosRegistroPeriodoAcademico
{
  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del año escolar (camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.anio_escolar_id || o.anioEscolarId !== undefined)
  @IsNotEmpty({ message: 'El anioEscolarId es obligatorio' })
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId?: string;

  @ApiPropertyOptional({
    description: 'Alias en snake_case para compatibilidad',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.anioEscolarId || o.anio_escolar_id !== undefined)
  @IsNotEmpty({ message: 'El anio_escolar_id es obligatorio' })
  @IsUUID('4', { message: 'El anio_escolar_id debe ser un UUID v4 válido' })
  anio_escolar_id?: string;

  @ApiPropertyOptional({
    description: 'Fecha de inicio del periodo académico (YYYY-MM-DD o ISO)',
    example: '2026-03-01',
  })
  @ValidateIf((o) => !o.fecha_inicio || o.fechaInicio !== undefined)
  @IsNotEmpty({ message: 'La fecha de inicio es obligatoria' })
  @IsDateString(
    {},
    { message: 'La fechaInicio debe tener formato de fecha válido' },
  )
  fechaInicio!: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para fecha de inicio',
    example: '2026-03-01',
  })
  @ValidateIf((o) => !o.fechaInicio || o.fecha_inicio !== undefined)
  @IsNotEmpty({ message: 'La fecha_inicio es obligatoria' })
  @IsDateString(
    {},
    { message: 'La fecha_inicio debe tener formato de fecha válido' },
  )
  fecha_inicio?: string;

  @ApiPropertyOptional({
    description:
      'Fecha de culminación del periodo académico (YYYY-MM-DD o ISO)',
    example: '2026-05-15',
  })
  @ValidateIf((o) => !o.fecha_fin || o.fechaFin !== undefined)
  @IsNotEmpty({ message: 'La fecha de fin es obligatoria' })
  @IsDateString(
    {},
    { message: 'La fechaFin debe tener formato de fecha válido' },
  )
  fechaFin!: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para fecha de fin',
    example: '2026-05-15',
  })
  @ValidateIf((o) => !o.fechaFin || o.fecha_fin !== undefined)
  @IsNotEmpty({ message: 'La fecha_fin es obligatoria' })
  @IsDateString(
    {},
    { message: 'La fecha_fin debe tener formato de fecha válido' },
  )
  fecha_fin?: string;

  @ApiProperty({
    description:
      'Número correlativo de orden del periodo académico (debe ser mayor a 0)',
    minimum: 1,
    example: 1,
  })
  @IsNotEmpty({ message: 'El orden del periodo es obligatorio' })
  @IsInt({ message: 'El orden debe ser un número entero' })
  @Min(1, { message: 'El orden debe ser mayor a 0' })
  orden!: number;

  @ApiPropertyOptional({
    description: 'Estado del periodo académico',
    enum: estado_periodo,
    default: estado_periodo.POR_ABRIR,
    example: estado_periodo.POR_ABRIR,
  })
  @IsOptional()
  @IsEnum(estado_periodo, {
    message: 'El estado debe ser POR_ABRIR, ABIERTO o CERRADO',
  })
  estado?: estado_periodo;
}
