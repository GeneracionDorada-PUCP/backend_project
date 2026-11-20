import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsUUID } from 'class-validator';

export class AprobarDescuentosDto {
  @ApiPropertyOptional({
    description: 'IDs de las matrículas a procesar (snake_case). Si se omite, procesa todas las matrículas en etapa PENDIENTE_VALIDACION_DESCUENTO.',
    type: [String],
  })
  @IsOptional()
  @IsArray({ message: 'matricula_ids debe ser un arreglo de UUIDs' })
  @IsUUID('all', { each: true, message: 'Cada elemento de matricula_ids debe ser un UUID válido' })
  matricula_ids?: string[];

  @ApiPropertyOptional({
    description: 'IDs de las matrículas a procesar (camelCase). Si se omite, procesa todas las matrículas en etapa PENDIENTE_VALIDACION_DESCUENTO.',
    type: [String],
  })
  @IsOptional()
  @IsArray({ message: 'matriculaIds debe ser un arreglo de UUIDs' })
  @IsUUID('all', { each: true, message: 'Cada elemento de matriculaIds debe ser un UUID válido' })
  matriculaIds?: string[];
}
