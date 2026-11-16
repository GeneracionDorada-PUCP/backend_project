import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/** Año escolar y filtros opcionales para acotar la lista de estudiantes de la libreta. */
export class EstudiantesLibretaQueryDto {
  @ApiProperty({ description: 'ID del año escolar' })
  @IsUUID('4')
  anioEscolarId!: string;

  @ApiPropertyOptional({ description: 'ID de la asignación de curso para filtrar por su sección' })
  @IsOptional()
  @IsUUID('4')
  asignacionCursoId?: string;

  @ApiPropertyOptional({ description: 'ID de la sección para filtrar la nómina' })
  @IsOptional()
  @IsUUID('4')
  seccionGradoAnioId?: string;
}
