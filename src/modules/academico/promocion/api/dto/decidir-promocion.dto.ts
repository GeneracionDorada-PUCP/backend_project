import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export class DecidirPromocionDto {
  @ApiPropertyOptional({
    description: 'Decisión del director sobre la promoción del estudiante',
    enum: ['PROMOVIDO', 'NO_PROMOVIDO', 'AUTOMATICO'],
  })
  @IsOptional()
  @IsIn(['PROMOVIDO', 'NO_PROMOVIDO', 'AUTOMATICO'])
  decision?: 'PROMOVIDO' | 'NO_PROMOVIDO' | 'AUTOMATICO';
}
