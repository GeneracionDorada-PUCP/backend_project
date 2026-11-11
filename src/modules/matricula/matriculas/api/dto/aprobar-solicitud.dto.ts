import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, Max, Min } from 'class-validator';

export class AprobarSolicitudDto {
  @ApiProperty({ description: 'Sección del grado destino con vacantes (UUID)' })
  @IsNotEmpty({ message: 'Seleccione una sección válida' }) // <-- Usa @IsNotEmpty en lugar de @IsUUID
  seccionGradoAnioId: string;

  @ApiProperty({ description: 'Porcentaje de descuento entre 0 y 100', example: 20 })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El porcentaje de descuento debe ser un número con hasta 2 decimales' },
  )
  @Min(0, { message: 'El porcentaje de descuento no puede ser negativo' })
  @Max(100, { message: 'El porcentaje de descuento no puede ser mayor a 100' })
  porcentajeDescuento: number;
}
