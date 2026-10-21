import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsEnum, IsUUID } from 'class-validator';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';

/**
 * @description Datos para liberar franjas de un día del horario.
 */
export class LiberarClaseDto {
  @ApiProperty({
    description: 'Día de las franjas a liberar',
    enum: DiaSemana,
    enumName: 'DiaSemana',
    example: DiaSemana.LUNES,
  })
  @IsEnum(DiaSemana, { message: 'dia debe ser un día de lunes a viernes' })
  dia: DiaSemana;

  @ApiProperty({
    description: 'Franjas a liberar; todas deben tener una clase colocada ese día',
    type: [String],
    format: 'uuid',
    example: ['b1c2d3e4-f5a6-4b7c-8d9e-0a1b2c3d4e5f'],
  })
  @IsArray({ message: 'franjaIds debe ser una lista' })
  @ArrayNotEmpty({ message: 'Debe indicar al menos una franja' })
  @IsUUID('4', { each: true, message: 'Cada franja debe ser un UUID v4 válido' })
  franjaIds: string[];
}
