import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';
import { CreatePeriodoAcademicoDto } from './create-periodo-academico.dto.js';
import { DatosActualizacionPeriodoAcademico } from '../../dominio/periodo-academico.types.js';

export class UpdatePeriodoAcademicoDto
  extends PartialType(CreatePeriodoAcademicoDto)
  implements DatosActualizacionPeriodoAcademico
{
  @ApiPropertyOptional({
    description: 'Fecha y hora de cierre del periodo académico (camelCase)',
    example: '2026-05-15T23:59:59.000Z',
  })
  @IsOptional()
  @IsDateString(
    {},
    { message: 'La fechaCierre debe tener formato de fecha válido' },
  )
  fechaCierre?: string | Date | null;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para fecha de cierre',
    example: '2026-05-15T23:59:59.000Z',
  })
  @IsOptional()
  @IsDateString(
    {},
    { message: 'La fecha_cierre debe tener formato de fecha válido' },
  )
  fecha_cierre?: string | Date | null;
}
