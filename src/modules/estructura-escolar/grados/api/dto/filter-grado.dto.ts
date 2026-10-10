import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { Transform } from 'class-transformer';
import { FiltroGrado } from '../../dominio/grado.types.js';

export class FilterGradoDto implements FiltroGrado {
  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del año escolar para incluir las secciones correspondientes por grado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId?: string;

  @ApiPropertyOptional({
    description: 'Filtrar por estado de vigencia del grado',
    example: true,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) {
      return true;
    }
    if (value === 'false' || value === false) {
      return false;
    }
    return value;
  })
  @IsBoolean({ message: 'vigente debe ser un valor booleano' })
  vigente?: boolean;

  @ApiPropertyOptional({
    description: 'Búsqueda textual por nombre del grado',
    example: 'Primaria',
  })
  @IsOptional()
  @IsString({ message: 'buscar debe ser una cadena de texto' })
  buscar?: string;
}
