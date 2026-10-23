import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsOptional, IsUUID } from 'class-validator';
import { DatosActualizacionDocente } from '../../dominio/docente.types.js';
import { CreateDocenteDto } from './create-docente.dto.js';

/**
 * @description DTO para la actualización parcial de un docente
 */
export class UpdateDocenteDto
  extends PartialType(CreateDocenteDto)
  implements DatosActualizacionDocente
{
  @ApiPropertyOptional({
    description:
      'Identificadores UUID v4 de los componentes curriculares (especialidades) asignados al docente. Puede ser una lista vacía para desasociar todos los cursos.',
    example: [
      'c8b5e9f1-3d2a-4f5b-9c7e-1a2b3c4d5e6f',
      'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    ],
    isArray: true,
  })
  @IsOptional()
  @IsArray({ message: 'componentesCurricularesIds debe ser un arreglo de UUIDs' })
  @ArrayUnique({
    message: 'No se permiten identificadores duplicados en componentesCurricularesIds',
  })
  @IsUUID('4', {
    each: true,
    message: 'Cada identificador de componente curricular debe ser un UUID v4 válido',
  })
  componentesCurricularesIds?: string[];
}

