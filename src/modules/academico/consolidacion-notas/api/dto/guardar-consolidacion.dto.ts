import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class ValidacionCompetenciaEstudianteDto {
  @IsUUID('4')
  matriculaId!: string;

  @IsUUID('4')
  competenciaId!: string;

  @IsString()
  @IsNotEmpty()
  nivel!: string;

  @IsOptional()
  @IsString()
  observacion?: string;
}

export class GuardarConsolidacionDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ValidacionCompetenciaEstudianteDto)
  validaciones?: ValidacionCompetenciaEstudianteDto[];

  @IsOptional()
  @IsBoolean()
  confirmarCierre?: boolean;
}

