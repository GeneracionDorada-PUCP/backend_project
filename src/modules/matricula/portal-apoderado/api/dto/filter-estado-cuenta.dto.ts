import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @description Hijo y periodo del estado de cuenta
 */
export class FilterEstadoCuentaDto {
  @ApiProperty({ description: 'Estudiante (UUID)' })
  @IsUUID('4', { message: 'estudianteId debe ser un UUID válido' })
  estudianteId: string;

  @ApiPropertyOptional({ description: 'Año escolar (UUID); por defecto el más reciente' })
  @IsOptional()
  @IsUUID('4', { message: 'anioEscolarId debe ser un UUID válido' })
  anioEscolarId?: string;
}
