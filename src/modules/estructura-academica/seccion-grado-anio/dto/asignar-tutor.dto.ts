import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description DTO para asignar o desasignar el docente tutor a una sección específica
 */
export class AsignarTutorDto {
  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del docente que asumirá la tutoría. Si no se envía o se envía null, se desasigna el tutor actual.',
    example: 'd9b2f3a4-1234-5678-9abc-def012345678',
    nullable: true,
  })
  @IsOptional()
  @IsUUID('4', { message: 'El docenteId debe ser un UUID v4 válido' })
  docenteId?: string | null;
}
