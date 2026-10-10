import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsUUID,
  IsNotEmpty,
  IsInt,
  IsDateString,
  IsOptional,
  IsEnum,
  Min,
  Max,
} from 'class-validator';
import {
  DatosRegistroAnioEscolar,
  estado_anio_escolar,
  modalidad_periodo,
} from '../../dominio/anio-escolar.types.js';

export class CreateAnioEscolarDto implements DatosRegistroAnioEscolar {
  @ApiProperty({
    description: 'Identificador UUID de la institución educativa',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID('4', { message: 'institucionId debe ser un UUID v4 válido' })
  @IsNotEmpty({ message: 'El ID de la institución es obligatorio' })
  institucionId: string;

  @ApiProperty({
    description: 'Identificador UUID de la política de promoción aplicable',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID('4', { message: 'politicaPromocionId debe ser un UUID v4 válido' })
  @IsNotEmpty({ message: 'El ID de la política de promoción es obligatorio' })
  politicaPromocionId: string;

  @ApiProperty({
    description: 'Año calendario lectivo (entre 2000 y 2100)',
    example: 2026,
  })
  @IsInt({ message: 'El año debe ser un número entero' })
  @Min(2000, { message: 'El año no puede ser menor a 2000' })
  @Max(2100, { message: 'El año no puede ser mayor a 2100' })
  @IsNotEmpty({ message: 'El año lectivo es obligatorio' })
  anio: number;

  @ApiProperty({
    description: 'Fecha de inicio del año escolar (YYYY-MM-DD o formato ISO)',
    example: '2026-03-01',
  })
  @IsDateString({}, { message: 'fechaInicio debe tener un formato de fecha válido' })
  @IsNotEmpty({ message: 'La fecha de inicio es obligatoria' })
  fechaInicio: string;

  @ApiProperty({
    description: 'Fecha de finalización del año escolar (YYYY-MM-DD o formato ISO)',
    example: '2026-12-20',
  })
  @IsDateString({}, { message: 'fechaFin debe tener un formato de fecha válido' })
  @IsNotEmpty({ message: 'La fecha de fin es obligatoria' })
  fechaFin: string;

  @ApiPropertyOptional({
    description: 'Estado del año escolar',
    enum: estado_anio_escolar,
    default: estado_anio_escolar.POR_ABRIR,
  })
  @IsEnum(estado_anio_escolar, {
    message: 'activo debe ser un estado_anio_escolar válido (POR_ABRIR, ACTIVO, CERRADO)',
  })
  @IsOptional()
  activo?: estado_anio_escolar;

  @ApiProperty({
    description: 'Modalidad de periodos del año escolar (BIMESTRE, TRIMESTRE, SEMESTRE)',
    enum: modalidad_periodo,
    example: modalidad_periodo.BIMESTRE,
  })
  @IsEnum(modalidad_periodo, {
    message: 'numPeriodos debe ser una modalidad_periodo válida (BIMESTRE, TRIMESTRE, SEMESTRE)',
  })
  @IsNotEmpty({ message: 'numPeriodos es obligatorio' })
  numPeriodos: modalidad_periodo;
}
