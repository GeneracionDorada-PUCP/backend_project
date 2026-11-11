import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { FichaSolicitudDto } from './ficha-solicitud.dto.js';

export class EnviarSolicitudDto {
  @ApiPropertyOptional({
    description: 'Grado al que postula; solo si el estudiante ingresa por admisión',
  })
  @IsOptional()
  // @IsUUID('all', { message: 'Seleccione un grado válido' }) <-- COMENTADO TEMPORALMENTE
  gradoId?: string;

  @ApiProperty({ type: FichaSolicitudDto })
  @ValidateNested()
  @Type(() => FichaSolicitudDto)
  ficha: FichaSolicitudDto;
}
