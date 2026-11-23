import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/**
 * @description Año escolar y grado en los que se inicia la matrícula de un estudiante ya
 * registrado (flujo de admisión)
 */
export class IniciarMatriculaEstudianteDto {
  @ApiProperty({ description: 'Año escolar en curso o por abrir (UUID)' })
  @IsUUID('all', { message: 'Seleccione un año escolar válido' })
  anioEscolarId: string;

  @ApiProperty({ description: 'Grado al que ingresa (UUID)' })
  @IsUUID('all', { message: 'Seleccione un grado válido' })
  gradoId: string;
}
