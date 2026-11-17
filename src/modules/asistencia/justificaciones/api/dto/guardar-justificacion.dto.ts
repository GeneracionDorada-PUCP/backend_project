import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export const MOTIVOS_JUSTIFICACION = [
  'ENFERMEDAD',
  'CITA_MEDICA',
  'EMERGENCIA_FAMILIAR',
  'FALLECIMIENTO_DE_FAMILIAR',
  'PROBLEMA_DE_TRANSPORTE',
  'VIAJE_FAMILIAR',
  'OTRO',
] as const;

export class GuardarJustificacionDto {
  @ApiProperty({ enum: [...MOTIVOS_JUSTIFICACION], example: 'ENFERMEDAD' })
  @IsIn([...MOTIVOS_JUSTIFICACION])
  motivo: (typeof MOTIVOS_JUSTIFICACION)[number];
}
