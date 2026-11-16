import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class ResultadoEstudianteDto {
  @IsUUID('4') matriculaId: string;
  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(20)
  nota?: number | null;
  @IsOptional() @IsString() nivel?: string;
}

export class GuardarCalificacionesDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResultadoEstudianteDto)
  resultados?: ResultadoEstudianteDto[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  eliminar?: string[];
}
