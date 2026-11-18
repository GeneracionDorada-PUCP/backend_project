import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';

/**
 * @description Datos para colocar una clase: un curso con su docente en franjas consecutivas de un
 * día.
 */
export class ColocarClaseDto {
  @ApiProperty({
    description:
      'Identificador del curso (componente curricular); debe ser del grado de la sección',
    format: 'uuid',
    example: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  })
  @IsUUID('4', { message: 'componenteId debe ser un UUID v4 válido' })
  componenteId: string;

  @ApiProperty({
    description: 'Identificador del docente que dicta el curso; debe estar habilitado para él',
    format: 'uuid',
    example: '3f1b6a52-8c0e-4d7a-9b1e-2a6c5d4e7f80',
  })
  @IsUUID('4', { message: 'docenteId debe ser un UUID v4 válido' })
  docenteId: string;

  @ApiProperty({
    description: 'Día de la clase, de lunes a viernes',
    enum: DiaSemana,
    enumName: 'DiaSemana',
    example: DiaSemana.LUNES,
  })
  @IsEnum(DiaSemana, { message: 'dia debe ser un día de lunes a viernes' })
  dia: DiaSemana;

  @ApiProperty({
    description:
      'Franjas de la jornada que ocupa la clase; deben ser consecutivas (el receso no las separa)',
    type: [String],
    format: 'uuid',
    example: ['b1c2d3e4-f5a6-4b7c-8d9e-0a1b2c3d4e5f', 'c2d3e4f5-a6b7-4c8d-9e0f-1b2c3d4e5f60'],
  })
  @IsArray({ message: 'franjaIds debe ser una lista' })
  @ArrayNotEmpty({ message: 'Debe indicar al menos una franja' })
  @IsUUID('4', { each: true, message: 'Cada franja debe ser un UUID v4 válido' })
  franjaIds: string[];

  @ApiPropertyOptional({
    description:
      'Espacio (aula o sala) propio de la clase. Sin él, la clase se da en el aula base de la sección',
    format: 'uuid',
    nullable: true,
    example: '8a9b0c1d-2e3f-4a5b-8c6d-7e8f9a0b1c2d',
  })
  @IsOptional()
  @IsUUID('4', { message: 'espacioId debe ser un UUID v4 válido' })
  espacioId?: string | null;
}
