import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/**
 * @description Datos para que el administrador inicie la matrícula por continuidad de un
 * estudiante del año anterior (AD-H01)
 */
export class IniciarContinuidadDto {
  @ApiProperty({ description: 'Estudiante que continúa (UUID)' })
  @IsUUID('all', { message: 'Seleccione un estudiante válido' })
  estudianteId: string;

  @ApiProperty({ description: 'Año escolar al que continúa (UUID)' })
  @IsUUID('all', { message: 'Seleccione un año escolar válido' })
  anioEscolarId: string;
}
