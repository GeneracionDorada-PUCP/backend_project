import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';

export enum TipoPersona {
  DOCENTE = 'docente',
  ESTUDIANTE = 'estudiante',
  APODERADO = 'apoderado',
}

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description DTO para recibir y validar los filtros de busqueda y consulta de personas
 */
export class FilterPersonaDto {
  @ApiPropertyOptional({
    description:
      'Termino de busqueda parcial para nombres, apellidos, DNI, codigo docente o codigo estudiante',
    example: 'Carlos',
  })
  @IsOptional()
  @IsString({ message: 'El termino de busqueda debe ser una cadena de texto' })
  buscar?: string;

  @ApiPropertyOptional({
    description: 'Tipo de rol a filtrar en el listado de personas',
    enum: TipoPersona,
    example: TipoPersona.DOCENTE,
  })
  @IsOptional()
  @IsEnum(TipoPersona, {
    message: 'El tipo debe ser docente, estudiante o apoderado',
  })
  tipo?: TipoPersona;

  @ApiPropertyOptional({
    description:
      'Filtro de estado activo o inactivo (aplica para docentes y estudiantes)',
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
  @IsBoolean({ message: 'El valor de activo debe ser un booleano' })
  activo?: boolean;
}
