import { Type } from 'class-transformer';
import { IsArray, IsInt, IsMilitaryTime, IsNotEmpty, Min, ValidateNested } from 'class-validator';

export class RecesoHorarioDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  despuesDeHora: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  duracionMin: number;
}

export class GuardarConfiguracionHorarioDto {
  @IsNotEmpty()
  @IsMilitaryTime()
  horaInicio: string;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'La duración de la hora pedagógica debe ser mayor que 0 minutos.' })
  duracionHoraMin: number;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'La cantidad de horas pedagógicas debe ser mayor que 0.' })
  cantidadHoras: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecesoHorarioDto)
  recesos: RecesoHorarioDto[];
}
