import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID, ValidateIf } from 'class-validator';
import { DatosRegistroDocenteComponente } from '../../dominio/docente-componente.types.js';

export class CreateDocenteComponenteDto
  implements DatosRegistroDocenteComponente
{
  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del docente (camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.docente_id || o.docenteId !== undefined)
  @IsNotEmpty({ message: 'El docenteId es obligatorio' })
  @IsUUID('4', { message: 'El docenteId debe ser un UUID v4 válido' })
  docenteId?: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para docenteId',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.docenteId || o.docente_id !== undefined)
  @IsNotEmpty({ message: 'El docente_id es obligatorio' })
  @IsUUID('4', { message: 'El docente_id debe ser un UUID v4 válido' })
  docente_id?: string;

  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del componente curricular (camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf(
    (o) => !o.componente_curricular_id || o.componenteCurricularId !== undefined,
  )
  @IsNotEmpty({ message: 'El componenteCurricularId es obligatorio' })
  @IsUUID('4', {
    message: 'El componenteCurricularId debe ser un UUID v4 válido',
  })
  componenteCurricularId?: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para componenteCurricularId',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf(
    (o) => !o.componenteCurricularId || o.componente_curricular_id !== undefined,
  )
  @IsNotEmpty({ message: 'El componente_curricular_id es obligatorio' })
  @IsUUID('4', {
    message: 'El componente_curricular_id debe ser un UUID v4 válido',
  })
  componente_curricular_id?: string;
}
