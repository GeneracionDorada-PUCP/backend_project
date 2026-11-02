import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';
import { FiltroDocente } from '../../dominio/docente.types.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description DTO para filtrar el listado de docentes por estado de actividad
 */
export class FilterDocenteDto implements FiltroDocente {
  @ApiPropertyOptional({
    description: 'Filtro por estado de actividad del docente (true: activo, false: inactivo)',
    example: true,
  })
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
  @IsBoolean({ message: 'El campo activo debe ser un valor booleano' })
  activo?: boolean;

  @ApiPropertyOptional({
    description: 'Año escolar para evaluar la vigencia del componente habilitado',
  })
  @IsOptional()
  @IsUUID('4')
  anioEscolarId?: string;

  @ApiPropertyOptional({
    description: 'Componente curricular que el docente está habilitado para enseñar',
  })
  @IsOptional()
  @IsUUID('4')
  componenteCurricularId?: string;
}
