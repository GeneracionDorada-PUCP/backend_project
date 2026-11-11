import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, ValidateIf } from 'class-validator';
import { ID_PERIODO_ANIO } from '../../dominio/tipos/reporte.types.js';

/**
 * @description Filtro del reporte de asistencia: el periodo a reportar.
 */
export class ConsultarReporteDto {
  @ApiPropertyOptional({
    description:
      'Id del periodo (bimestre) a reportar, o `anio` para todo el año hasta hoy; si se omite, el periodo en curso',
    example: 'anio',
  })
  // `anio` es un valor especial que no es UUID; sin valor, se aplica el periodo por defecto.
  @ValidateIf(
    (dto: ConsultarReporteDto) => dto.periodoId !== undefined && dto.periodoId !== ID_PERIODO_ANIO,
  )
  @IsUUID(undefined, { message: 'periodoId debe ser un UUID o el valor anio.' })
  periodoId?: string;
}
