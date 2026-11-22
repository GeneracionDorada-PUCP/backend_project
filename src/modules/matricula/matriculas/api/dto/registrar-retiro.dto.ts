import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsString, MaxLength, MinLength } from 'class-validator';
import { LONGITUD_MAXIMA_MOTIVO_RETIRO } from '../../matriculas.constants.js';

/** Mínimo de caracteres para que el motivo del retiro sea entendible. */
const LONGITUD_MINIMA_MOTIVO_RETIRO = 5;

/**
 * @description Datos del retiro de un estudiante del colegio (AD-H01 / AD-H14)
 */
export class RegistrarRetiroDto {
  @ApiProperty({ description: 'Fecha efectiva del retiro', example: '2026-11-15' })
  @IsDateString({}, { message: 'Ingrese una fecha de retiro válida' })
  fechaRetiro: string;

  @ApiProperty({ description: 'Motivo del retiro', example: 'Traslado a otra institución' })
  @IsString({ message: 'Ingrese el motivo del retiro' })
  @MinLength(LONGITUD_MINIMA_MOTIVO_RETIRO, {
    message: `El motivo debe tener al menos ${LONGITUD_MINIMA_MOTIVO_RETIRO} caracteres`,
  })
  @MaxLength(LONGITUD_MAXIMA_MOTIVO_RETIRO, {
    message: `El motivo no debe superar los ${LONGITUD_MAXIMA_MOTIVO_RETIRO} caracteres`,
  })
  motivo: string;
}
