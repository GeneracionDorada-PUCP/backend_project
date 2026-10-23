import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { DatosAsignarTutor } from '../../dominio/seccion-grado-anio.types.js';

/**
 * @description DTO para asignar o desasignar el docente tutor a una sección específica
 */
export class AsignarTutorDto implements DatosAsignarTutor {
  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del docente que asumirá la tutoría. Si no se envía o se envía null, se desasigna el tutor actual.',
    example: '123e4567-e89b-12d3-a456-426614174000',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, val) => val !== null && val !== undefined)
  @IsUUID('4', { message: 'El docenteId debe ser un UUID v4 válido' })
  docenteId?: string | null;
}
