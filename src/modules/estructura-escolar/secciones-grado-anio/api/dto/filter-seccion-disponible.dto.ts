import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';
import { FiltroSeccionDisponible } from '../../dominio/seccion-grado-anio.types.js';

/**
 * @description DTO de filtro para consultar secciones disponibles para tutoría en un año escolar
 */
export class FilterSeccionDisponibleDto implements FiltroSeccionDisponible {
  @ApiProperty({
    description: 'Identificador único (UUID v4) del año escolar a consultar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El anioEscolarId es obligatorio' })
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId!: string;
}
