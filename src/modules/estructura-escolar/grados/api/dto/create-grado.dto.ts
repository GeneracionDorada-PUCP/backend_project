import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsBoolean,
  IsOptional,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { DatosRegistroGrado } from '../../dominio/grado.types.js';

export class CreateGradoDto implements DatosRegistroGrado {
  @ApiProperty({
    description: 'Nombre del grado escolar',
    example: '1° de Primaria',
    maxLength: 100,
  })
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre del grado es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede superar los 100 caracteres' })
  nombre: string;

  @ApiProperty({
    description: 'Edad mínima recomendada para el grado en años cumplidos',
    example: 6,
  })
  @IsInt({ message: 'La edad inferior debe ser un número entero' })
  @Min(0, { message: 'La edad inferior no puede ser negativa' })
  @Max(100, { message: 'La edad inferior no puede superar los 100 años' })
  @IsNotEmpty({ message: 'La edad inferior es obligatoria' })
  edadInferior: number;

  @ApiProperty({
    description: 'Edad máxima recomendada para el grado en años cumplidos',
    example: 7,
  })
  @IsInt({ message: 'La edad superior debe ser un número entero' })
  @Min(0, { message: 'La edad superior no puede ser negativa' })
  @Max(100, { message: 'La edad superior no puede superar los 100 años' })
  @IsNotEmpty({ message: 'La edad superior es obligatoria' })
  edadSuperior: number;

  @ApiPropertyOptional({
    description: 'Indica si el grado se encuentra vigente para asignación',
    example: true,
    default: true,
  })
  @IsBoolean({ message: 'vigente debe ser un valor booleano' })
  @IsOptional()
  vigente?: boolean;
}
