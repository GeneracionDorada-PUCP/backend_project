import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsEnum, IsUUID, ValidateIf } from 'class-validator';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';

/**
 * @description Datos para cambiar el espacio propio de las franjas de una clase.
 */
export class CambiarEspacioClaseDto {
  @ApiProperty({
    description: 'Día de la clase',
    enum: DiaSemana,
    enumName: 'DiaSemana',
    example: DiaSemana.LUNES,
  })
  @IsEnum(DiaSemana, { message: 'dia debe ser un día de lunes a viernes' })
  dia: DiaSemana;

  @ApiProperty({
    description:
      'Franjas de la clase a las que se cambia el espacio; todas deben tener clase ese día',
    type: [String],
    format: 'uuid',
  })
  @IsArray({ message: 'franjaIds debe ser una lista' })
  @ArrayNotEmpty({ message: 'Debe indicar al menos una franja' })
  @IsUUID('4', { each: true, message: 'Cada franja debe ser un UUID v4 válido' })
  franjaIds: string[];

  @ApiProperty({
    description: 'Nuevo espacio propio de la clase, o null para que use el aula base de la sección',
    format: 'uuid',
    nullable: true,
  })
  @ValidateIf((dto: CambiarEspacioClaseDto) => dto.espacioId !== null)
  @IsUUID('4', { message: 'espacioId debe ser un UUID v4 válido o null' })
  espacioId: string | null;
}
