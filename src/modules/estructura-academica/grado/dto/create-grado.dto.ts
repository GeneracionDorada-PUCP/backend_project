import {
    IsString,
    IsNotEmpty,
    MaxLength,
    IsBoolean,
    IsOptional,
    IsInt,
} from 'class-validator';

export class CreateGradoDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(60)
    nombre: string;

    @IsBoolean()
    @IsOptional()
    vigente?: boolean;

    @IsInt()
    @IsOptional()
    edad_inferior?: number;

    @IsInt()
    @IsOptional()
    edad_superior?: number;
}
