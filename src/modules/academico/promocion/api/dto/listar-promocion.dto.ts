import { IsOptional, IsString, IsUUID } from 'class-validator';

export class ListarPromocionDto {
  @IsUUID('4')
  anioEscolarId!: string;

  @IsOptional()
  @IsUUID('4')
  seccionGradoAnioId?: string;

  @IsOptional()
  @IsString()
  busqueda?: string;
}
