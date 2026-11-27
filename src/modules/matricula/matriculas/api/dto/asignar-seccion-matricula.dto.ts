import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * @description Sección que el encargado asigna a una matrícula antes de emitir su orden de pago
 */
export class AsignarSeccionMatriculaDto {
  @ApiProperty({ description: 'Sección del grado destino con vacantes (UUID)' })
  @IsNotEmpty({ message: 'Seleccione una sección' })
  @IsUUID('all', { message: 'Seleccione una sección válida' })
  seccionGradoAnioId: string;
}
