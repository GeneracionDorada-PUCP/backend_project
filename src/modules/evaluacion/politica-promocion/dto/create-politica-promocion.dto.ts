import { IsString, IsNotEmpty, IsOptional, MaxLength, IsDateString, IsEnum } from 'class-validator';
import { estado_politica } from '@prisma/client';

export class CreatePoliticaPromocionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  version?: string;

  @IsDateString()
  @IsOptional()
  fecha_vigencia_inicio?: string;

  @IsDateString()
  @IsOptional()
  fecha_vigencia_fin?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  fuente_normativa?: string;

  @IsEnum(estado_politica)
  @IsOptional()
  estado?: estado_politica;
}
