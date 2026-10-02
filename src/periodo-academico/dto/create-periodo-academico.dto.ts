import { IsNotEmpty, IsUUID, IsDateString, IsBoolean, IsOptional } from 'class-validator';

export class CreatePeriodoAcademicoDto {
  @IsNotEmpty()
  @IsUUID()
  anio_escolar_id: string;

  @IsNotEmpty()
  @IsDateString()
  fecha_inicio: string; // ISO date string

  @IsNotEmpty()
  @IsDateString()
  fecha_fin: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
