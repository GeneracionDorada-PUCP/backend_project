import { IsUUID, IsOptional, IsEnum, IsDateString } from 'class-validator';

export enum EstadoHorario {
  Borrador = 'Borrador',
  Publicado = 'Publicado',
}

export class CreateHorarioDto {
  @IsUUID()
  seccion_grado_anio_id: string;

  @IsOptional()
  @IsEnum(EstadoHorario)
  estado?: EstadoHorario;

  @IsOptional()
  @IsDateString()
  fecha_publicacion?: string;
}
