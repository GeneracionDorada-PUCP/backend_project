import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, Matches } from 'class-validator';

const MENSAJE_FORMATO = 'La fecha debe tener el formato AAAA-MM-DD.';
const MENSAJE_EXISTENCIA = 'La fecha debe existir en el calendario.';

/**
 * @description Filtro de la consulta de asistencia: el día a consultar.
 */
export class ConsultarAsistenciaDto {
  @ApiPropertyOptional({
    description: 'Día a consultar, AAAA-MM-DD; si se omite, es hoy en Lima',
    example: '2026-10-27',
  })
  @IsOptional()
  // IsISO8601 estricto descarta días que no existen (2026-02-30) pero admite fecha con hora.
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: MENSAJE_FORMATO })
  @IsISO8601({ strict: true }, { message: MENSAJE_EXISTENCIA })
  fecha?: string;
}
