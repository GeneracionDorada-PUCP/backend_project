import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';
import { DatosRegistroComponenteGrado } from '../../dominio/componente-grado.types.js';

export class CreateComponenteGradoDto implements DatosRegistroComponenteGrado {
  @ApiProperty({
    description: 'Identificador único (UUID) del componente curricular',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El componenteCurricularId es obligatorio' })
  @IsUUID('4', {
    message: 'El componenteCurricularId debe ser un UUID v4 válido',
  })
  componenteCurricularId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del grado escolar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El gradoId es obligatorio' })
  @IsUUID('4', { message: 'El gradoId debe ser un UUID v4 válido' })
  gradoId: string;
}
