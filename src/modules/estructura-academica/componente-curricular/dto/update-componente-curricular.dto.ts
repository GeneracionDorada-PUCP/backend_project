import { IsString, IsOptional, IsInt, MaxLength, IsUUID } from 'class-validator';

export class UpdateComponenteCurricularDto {
  @IsOptional()
  @IsUUID()
  area_curricular_id?: string;

  @IsOptional()
  @IsInt()
  horas_semanas?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  descripcion?: string;
}
