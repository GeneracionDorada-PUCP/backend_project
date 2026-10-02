import {
    IsUUID,
    IsString,
    IsNotEmpty,
    IsOptional,
    MaxLength,
} from 'class-validator';

export class CreateCompetenciaDto {
    @IsUUID()
    @IsNotEmpty()
    area_curricular_id: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    nombre: string;

    @IsOptional()
    @IsString()
    descripcion?: string;

    @IsOptional()
    @IsString()
    @MaxLength(30)
    ciclo?: string;
}
