import { IsUUID, IsNotEmpty, IsInt, IsDateString, IsOptional, IsEnum } from 'class-validator';
import { estado_anio_escolar, modalidad_periodo } from '@prisma/client';

export class CreateAnioEscolarDto {
  @IsUUID()
  @IsNotEmpty()
  institucion_id: string;

  @IsUUID()
  @IsNotEmpty()
  politica_promocion_id: string;

  @IsInt()
  @IsNotEmpty()
  anio: number;

  @IsDateString()
  @IsNotEmpty()
  fecha_inicio: string;

  @IsDateString()
  @IsNotEmpty()
  fecha_fin: string;

  @IsEnum(estado_anio_escolar)
  @IsOptional()
  activo?: estado_anio_escolar;

  @IsEnum(modalidad_periodo)
  @IsOptional()
  num_periodos?: modalidad_periodo;
}
