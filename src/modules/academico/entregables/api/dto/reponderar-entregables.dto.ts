import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsInt, IsNotEmpty, IsNumber, IsUUID, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * @fileoverview DTO para la actualización atómica en lote de ponderaciones de entregables.
 * @author Claudia Chauca Polanco / Generación Dorada
 * @date 20/10/2026
 * @description Modela el payload necesario para recalibrar los pesos y la fórmula de un curso y periodo.
 */

export class ItemReponderarEntregableDto {
  @ApiProperty({
    description: 'Identificador único (UUID) del entregable a reponderar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El id del entregable es obligatorio' })
  @IsUUID('4', { message: 'El id debe ser un UUID v4 válido' })
  id: string;

  @ApiProperty({
    description: 'Nuevo peso asignado al entregable (número entre 0 y 100)',
    example: 25,
  })
  @IsNotEmpty({ message: 'El pesoComponente es obligatorio' })
  @Type(() => Number)
  @IsNumber({}, { message: 'El pesoComponente debe ser un número válido' })
  @IsInt({ message: 'El pesoComponente debe ser un número entero' })
  @Min(0, { message: 'El pesoComponente no puede ser menor a 0' })
  @Max(100, { message: 'El pesoComponente no puede ser mayor a 100' })
  pesoComponente: number;
}

export class ReponderarEntregablesDto {
  @ApiProperty({
    description: 'Identificador único (UUID) de la asignación de curso',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El asignacionCursoId es obligatorio' })
  @IsUUID('4', { message: 'El asignacionCursoId debe ser un UUID v4 válido' })
  asignacionCursoId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del periodo académico / bimestre',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El periodoAcademicoId es obligatorio' })
  @IsUUID('4', { message: 'El periodoAcademicoId debe ser un UUID v4 válido' })
  periodoAcademicoId: string;

  @ApiProperty({
    description: 'Lista de entregables con sus nuevos pesos para actualizar en lote',
    type: [ItemReponderarEntregableDto],
  })
  @IsArray({ message: 'Los items deben ser un arreglo de entregables y pesos' })
  @ValidateNested({ each: true })
  @Type(() => ItemReponderarEntregableDto)
  items: ItemReponderarEntregableDto[];
}
