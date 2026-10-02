import { IsUUID, IsNotEmpty, IsOptional, IsString, MaxLength, IsDateString, IsNumber, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { estado_entregable } from '@prisma/client';

export class CreateEntregableDto {
  @IsUUID()
  @IsNotEmpty()
  asignacion_curso_id: string;

  @IsUUID()
  @IsNotEmpty()
  periodo_academico_id: string;

  @IsOptional()
  @IsUUID()
  competencia_id?: string;

  @IsOptional()
  @IsUUID()
  entregable_padre_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  titulo: string;

  @IsOptional()
  @IsString()
  descripcion?: string;

  @IsOptional()
  @IsDateString()
  fecha_limite?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  peso_componente?: number;

  @IsOptional()
  @IsEnum(estado_entregable)
  estado?: estado_entregable;
}
