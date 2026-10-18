import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsEnum, IsUUID } from 'class-validator';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';

/**
 * @description Parámetros para consultar qué docentes pueden dictar un curso en unas franjas.
 * Las franjas se envían separadas por comas: `franjaIds=id1,id2`.
 */
export class FiltroDisponibilidadDto {
  @ApiProperty({
    description: 'Identificador del curso (componente curricular)',
    format: 'uuid',
    example: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  })
  @IsUUID('4', { message: 'componenteId debe ser un UUID v4 válido' })
  componenteId: string;

  @ApiProperty({
    description: 'Día de la clase, de lunes a viernes',
    enum: DiaSemana,
    enumName: 'DiaSemana',
    example: DiaSemana.LUNES,
  })
  @IsEnum(DiaSemana, { message: 'dia debe ser un día de lunes a viernes' })
  dia: DiaSemana;

  @ApiProperty({
    description: 'Franjas de la clase, separadas por comas',
    type: String,
    example: 'b1c2d3e4-f5a6-4b7c-8d9e-0a1b2c3d4e5f,c2d3e4f5-a6b7-4c8d-9e0f-1b2c3d4e5f60',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',').filter(Boolean) : value,
  )
  @IsArray({ message: 'franjaIds debe ser una lista separada por comas' })
  @ArrayNotEmpty({ message: 'Debe indicar al menos una franja' })
  @IsUUID('4', { each: true, message: 'Cada franja debe ser un UUID v4 válido' })
  franjaIds: string[];
}
