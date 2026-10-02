import { IsUUID, IsOptional, IsString, MaxLength, IsInt, Min } from 'class-validator';

export class CreateSeccionGradoAnioDto {
  @IsUUID()
  anio_escolar_id: string;

  @IsUUID()
  grado_id: string;

  @IsOptional()
  @IsUUID()
  docente_tutor_id?: string;

  @IsString()
  @MaxLength(30)
  nombre: string;

  @IsInt()
  @Min(1)
  aforo: number;
}
