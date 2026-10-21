import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/**
 * @description Datos para cambiar el docente de un curso en todas sus clases de la sección.
 */
export class ReasignarDocenteDto {
  @ApiProperty({
    description: 'Identificador del nuevo docente; debe estar habilitado para el curso',
    format: 'uuid',
    example: '3f1b6a52-8c0e-4d7a-9b1e-2a6c5d4e7f80',
  })
  @IsUUID('4', { message: 'docenteId debe ser un UUID v4 válido' })
  docenteId: string;
}
