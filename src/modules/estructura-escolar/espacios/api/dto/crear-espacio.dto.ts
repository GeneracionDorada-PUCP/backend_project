import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import {
  CAPACIDAD_MAXIMA,
  DESCRIPCION_MAXIMA,
  NOMBRE_MAXIMO,
  NOMBRE_MINIMO,
  TIPOS_ESPACIO,
  type TipoEspacio,
} from '../../dominio/tipos/espacio.types.js';

/**
 * @description Datos para agregar un espacio. Las reglas del dominio (nombre recortado, descripción en
 * blanco como vacía) se vuelven a aplicar en el servicio.
 */
export class CrearEspacioDto {
  @ApiProperty({
    description: 'Nombre del espacio, único en el colegio',
    example: 'Sala de música',
  })
  @IsString({ message: 'El nombre debe ser texto' })
  @Length(NOMBRE_MINIMO, NOMBRE_MAXIMO, {
    message: `El nombre debe tener entre ${NOMBRE_MINIMO} y ${NOMBRE_MAXIMO} caracteres`,
  })
  nombre: string;

  @ApiProperty({ description: 'Tipo de espacio', enum: TIPOS_ESPACIO, example: 'SALA_DE_MUSICA' })
  @IsEnum(TIPOS_ESPACIO, { message: 'El tipo de espacio no es válido' })
  tipo: TipoEspacio;

  @ApiProperty({
    description: 'Cantidad de personas que caben (entero de 1 a 500)',
    example: 25,
    minimum: 1,
    maximum: CAPACIDAD_MAXIMA,
  })
  @IsInt({ message: 'La capacidad debe ser un número entero' })
  @Min(1, { message: 'La capacidad debe ser al menos 1' })
  @Max(CAPACIDAD_MAXIMA, { message: `La capacidad no puede pasar de ${CAPACIDAD_MAXIMA}` })
  capacidad: number;

  @ApiPropertyOptional({
    description: 'Para qué se usa el espacio',
    example: 'Taller de música por turnos',
    maxLength: DESCRIPCION_MAXIMA,
  })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser texto' })
  @MaxLength(DESCRIPCION_MAXIMA, {
    message: `La descripción no puede pasar de ${DESCRIPCION_MAXIMA} caracteres`,
  })
  descripcion?: string;
}
