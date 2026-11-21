import { Type } from 'class-transformer';
import { IsArray, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';

export class ItemEvaluacionTutoriaDto {
  @IsUUID()
  @IsNotEmpty()
  matriculaId: string;

  @IsOptional()
  @IsIn(['AD', 'A', 'B', 'C', null, ''])
  conducta?: string | null;

  @IsOptional()
  @IsString()
  apreciacion?: string | null;
}

export class GuardarEvaluacionTutoriaDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemEvaluacionTutoriaDto)
  evaluaciones: ItemEvaluacionTutoriaDto[];
}

