import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class AprobarSolicitudDto {
  @ApiPropertyOptional({ description: 'Sección del grado destino con vacantes (UUID). Si se omite, se asigna automáticamente la sección con mayor disponibilidad.' })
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
}
