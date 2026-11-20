import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import {
  TIPOS_ESPACIO,
  type FiltroEspacios,
  type TipoEspacio,
} from '../../dominio/tipos/espacio.types.js';

/** @description Filtros del listado de espacios; sin filtros se devuelven todos. */
export class FiltroEspaciosDto implements FiltroEspacios {
  @ApiPropertyOptional({ description: 'Solo los activos (true) o solo los inactivos (false)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) {
      return true;
    }
    if (value === 'false' || value === false) {
      return false;
    }
    return value;
  })
  @IsBoolean({ message: 'activo debe ser verdadero o falso' })
  activo?: boolean;

  @ApiPropertyOptional({ description: 'Filtrar por tipo de espacio', enum: TIPOS_ESPACIO })
  @IsOptional()
  @IsEnum(TIPOS_ESPACIO, { message: 'El tipo de espacio no es válido' })
  tipo?: TipoEspacio;
}
