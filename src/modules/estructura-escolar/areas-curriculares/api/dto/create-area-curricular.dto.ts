import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  MaxLength,
  IsBoolean,
} from 'class-validator';
import { DatosRegistroAreaCurricular } from '../../dominio/area-curricular.types.js';

export class CreateAreaCurricularDto implements DatosRegistroAreaCurricular {
  @ApiProperty({
    description: 'Nombre del área curricular',
    maxLength: 100,
    example: 'Matemática',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({
    description: 'Descripción detallada del área curricular',
    example: 'Desarrollo del pensamiento lógico-matemático y resolución de problemas',
  })
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiPropertyOptional({
    description: 'Indica si el área curricular se encuentra vigente',
    default: true,
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  vigencia?: boolean;
}
