import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';
import { PersonaApoderadoEntity } from './persona-apoderado.entity.js';

/**
 * @description Representa a un estudiante vinculado al apoderado
 */
export class EstudianteVinculadoEntity {
  @ApiProperty({ description: 'ID del estudiante (UUID)' })
  id: string;

  @ApiProperty({ description: 'Código institucional del estudiante' })
  codigoEstudiante: string;

  @ApiProperty({ description: 'Parentesco con el estudiante', enum: parentesco })
  parentesco: parentesco;

  @ApiProperty({ description: 'Indica si es el apoderado principal del estudiante' })
  esPrincipal: boolean;

  @ApiPropertyOptional({
    description: 'Datos personales del estudiante',
    type: PersonaApoderadoEntity,
  })
  persona?: PersonaApoderadoEntity;
}
