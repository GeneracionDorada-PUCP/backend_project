import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * @description Observación con la que el encargado devuelve la ficha a la familia
 */
export class ObservarSolicitudDto {
  @ApiProperty({
    example: 'El certificado médico adjunto no tiene firma del especialista; adjunte uno firmado.',
  })
  @IsString({ message: 'La observación debe ser texto' })
  @IsNotEmpty({ message: 'Escriba la observación para la familia' })
  @MinLength(10, { message: 'La observación debe tener al menos 10 caracteres' })
  @MaxLength(500, { message: 'La observación no debe superar los 500 caracteres' })
  observacion: string;
}
