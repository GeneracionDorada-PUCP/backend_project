import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMinSize, IsArray, IsUUID } from 'class-validator';

/** Acepta una lista repetida (?id=a&id=b) o separada por comas (?id=a,b). */
const aLista = ({ value }: { value: unknown }): unknown => {
  if (Array.isArray(value)) {
    return value;
  }
  return typeof value === 'string' && value.length > 0 ? value.split(',') : [];
};

/**
 * @description Secciones de las que se listan los alumnos que pueden recibir un cobro (AD-H11)
 */
export class FilterCandidatosCobroDto {
  @ApiProperty({ description: 'Año escolar (UUID)' })
  @IsUUID('all', { message: 'anioEscolarId debe ser un UUID válido' })
  anioEscolarId: string;

  @ApiProperty({ type: [String], description: 'Secciones separadas por comas' })
  @Transform(aLista)
  @IsArray({ message: 'Seleccione al menos una sección' })
  @ArrayMinSize(1, { message: 'Seleccione al menos una sección' })
  @IsUUID('all', { each: true, message: 'Alguna de las secciones no es válida' })
  seccionIds: string[];
}
