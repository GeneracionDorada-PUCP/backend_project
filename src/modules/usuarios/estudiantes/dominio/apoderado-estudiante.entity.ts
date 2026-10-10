import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';
import { PersonaEstudianteEntity } from './persona-estudiante.entity.js';

/**
 * @description Representa la vinculación de un apoderado con el estudiante
 */
export class ApoderadoEstudianteEntity {
  @ApiProperty({ description: 'ID del apoderado (UUID)' })
  id: string;

  @ApiProperty({ description: 'Parentesco con el estudiante', enum: parentesco })
  parentesco: parentesco;

  @ApiProperty({ description: 'Indica si es el apoderado principal' })
  esPrincipal: boolean;

  @ApiPropertyOptional({
    description: 'Información personal del apoderado',
    type: PersonaEstudianteEntity,
  })
  persona?: PersonaEstudianteEntity;
}
