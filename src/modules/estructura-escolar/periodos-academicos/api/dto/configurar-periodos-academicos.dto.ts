import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsInt, Min, ValidateNested } from 'class-validator';

export class PeriodoAcademicoConfiguracionItemDto {
  @ApiProperty({ minimum: 1, example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  orden!: number;

  @ApiProperty({ example: '2027-03-08' })
  @IsDateString({}, { message: 'La fecha de inicio debe tener formato YYYY-MM-DD' })
  fechaInicio!: string;

  @ApiProperty({ example: '2027-05-14' })
  @IsDateString({}, { message: 'La fecha de fin debe tener formato YYYY-MM-DD' })
  fechaFin!: string;
}

export class ConfigurarPeriodosAcademicosDto {
  @ApiProperty({ type: [PeriodoAcademicoConfiguracionItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PeriodoAcademicoConfiguracionItemDto)
  periodos!: PeriodoAcademicoConfiguracionItemDto[];
}
