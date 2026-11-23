import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { LONGITUD_MAXIMA_MOTIVO_DESCUENTO } from '../../matriculas.constants.js';

export class AprobarSolicitudDto {
  @ApiPropertyOptional({
    description:
      'Sección del grado destino con vacantes (UUID). Si se omite, se asigna automáticamente la sección con mayor disponibilidad.',
  })
  @IsOptional()
  @IsUUID('all', { message: 'Seleccione una sección válida' })
  seccionGradoAnioId?: string;

  @ApiProperty({ description: 'Porcentaje de descuento entre 0 y 100', example: 20 })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El porcentaje de descuento debe ser un número con hasta 2 decimales' },
  )
  @Min(0, { message: 'El porcentaje de descuento no puede ser negativo' })
  @Max(100, { message: 'El porcentaje de descuento no puede ser mayor a 100' })
  porcentajeDescuento: number;

  @ApiPropertyOptional({
    description: 'Motivo del descuento, visible para el apoderado',
    example: 'Beca por rendimiento académico',
  })
  @IsOptional()
  @IsString({ message: 'El motivo del descuento debe ser texto' })
  @MaxLength(LONGITUD_MAXIMA_MOTIVO_DESCUENTO, {
    message: `El motivo del descuento no debe superar los ${LONGITUD_MAXIMA_MOTIVO_DESCUENTO} caracteres`,
  })
  motivoDescuento?: string;
}
