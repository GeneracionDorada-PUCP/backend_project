import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { estado_matricula } from '@prisma/client';
import { FiltroMatricula } from '../../dominio/matricula.types.js';

/**
 * @description Filtros del listado de matrículas
 */
export class FilterMatriculaDto implements FiltroMatricula {
  @ApiPropertyOptional({ description: 'Año escolar (UUID)' })
  @IsOptional()
  @IsUUID('4', { message: 'anioEscolarId debe ser un UUID válido' })
  anioEscolarId?: string;

  @ApiPropertyOptional({ enum: estado_matricula })
  @IsOptional()
  @IsEnum(estado_matricula, { message: 'El estado de matrícula no es válido' })
  estado?: estado_matricula;

  @ApiPropertyOptional({ description: 'Sección (UUID)' })
  @IsOptional()
  @IsUUID('4', { message: 'seccionGradoAnioId debe ser un UUID válido' })
  seccionGradoAnioId?: string;

  @ApiPropertyOptional({ description: 'Texto a buscar en nombres, apellidos, DNI o código' })
  @IsOptional()
  @IsString({ message: 'El texto de búsqueda debe ser texto' })
  @MaxLength(100, { message: 'El texto de búsqueda no debe superar los 100 caracteres' })
  buscar?: string;
}
