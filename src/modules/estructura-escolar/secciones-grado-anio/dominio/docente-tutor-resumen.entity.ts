import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PersonaDocenteEntity } from '../../../usuarios/docentes/dominio/persona-docente.entity.js';

/**
 * @description Representación resumida del docente tutor de una sección
 */
export class DocenteTutorResumenEntity {
  @ApiProperty({ description: 'Identificador único del docente (UUID)' })
  id: string;

  @ApiProperty({ description: 'Código institucional del docente' })
  codigoDocente: string;

  @ApiProperty({ description: 'Indica si el docente se encuentra en estado activo' })
  activo: boolean;

  @ApiPropertyOptional({
    description: 'Información personal del docente tutor',
    type: PersonaDocenteEntity,
  })
  persona?: PersonaDocenteEntity;
}
