import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/** Año escolar y, opcionalmente, curso para acotar la lista de estudiantes de la libreta. */
export class EstudiantesLibretaQueryDto {
  @ApiProperty({ description: 'ID del año escolar' })
  @IsUUID('4')
  anioEscolarId!: string;

  @ApiPropertyOptional({ description: 'ID de la asignación de curso para filtrar por su sección' })
  @IsOptional()
  @IsUUID('4')
  asignacionCursoId?: string;
}
