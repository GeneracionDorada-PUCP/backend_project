import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';

/** Máximo de estudiantes por consulta; alcanza para una página del listado. */
const MAXIMO_ESTUDIANTES_POR_CONSULTA = 200;

/** Acepta una lista repetida (?ids=a&ids=b) o separada por comas (?ids=a,b). */
const aLista = ({ value }: { value: unknown }): unknown => {
  if (Array.isArray(value)) {
    return value;
  }
  return typeof value === 'string' && value.length > 0 ? value.split(',') : [];
};

/**
 * @description Estudiantes de los que se consulta la situación de matrícula
 */
export class FilterSituacionEstudiantesDto {
  @ApiProperty({ type: [String], description: 'IDs de estudiantes separados por comas' })
  @Transform(aLista)
  @IsArray({ message: 'Indique al menos un estudiante' })
  @ArrayMinSize(1, { message: 'Indique al menos un estudiante' })
  @ArrayMaxSize(MAXIMO_ESTUDIANTES_POR_CONSULTA, {
    message: `Consulte como máximo ${MAXIMO_ESTUDIANTES_POR_CONSULTA} estudiantes a la vez`,
  })
  @IsUUID('all', { each: true, message: 'Alguno de los estudiantes no es válido' })
  ids: string[];
}
