import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { estado_anio_escolar } from '../../dominio/anio-escolar.types.js';

/** Solo se permiten las transiciones ACTIVO y CERRADO. POR_ABRIR es el estado inicial automático. */
const ESTADOS_PERMITIDOS = [estado_anio_escolar.ACTIVO, estado_anio_escolar.CERRADO] as const;
type EstadoTransicion = (typeof ESTADOS_PERMITIDOS)[number];

/**
 * @description Payload para cambiar el estado de un año escolar.
 *
 * - POR_ABRIR → ACTIVO: solo si no hay otro año ACTIVO en la institución.
 * - ACTIVO    → CERRADO: sin restricciones adicionales.
 */
export class CambiarEstadoAnioDto {
  @ApiProperty({
    description: 'Nuevo estado del año escolar',
    enum: ESTADOS_PERMITIDOS,
    example: estado_anio_escolar.ACTIVO,
  })
  @IsEnum(ESTADOS_PERMITIDOS, {
    message: 'estado debe ser ACTIVO o CERRADO',
  })
  @IsNotEmpty()
  estado: EstadoTransicion;
}
