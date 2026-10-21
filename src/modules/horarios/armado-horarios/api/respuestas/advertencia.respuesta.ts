import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { CodigoAdvertencia } from '../../dominio/tipos/horario.types.js';

/**
 * @description Aviso de que un curso del horario quedó desactualizado respecto de la configuración.
 */
export class AdvertenciaRespuesta {
  @ApiProperty({
    description:
      'DOCENTE_NO_DISPONIBLE: el docente fue desactivado; CURSO_FUERA_DEL_GRADO: el curso ya no es del grado y aún tiene clases; HORAS_MODIFICADAS: las horas semanales del curso cambiaron y ya no coinciden con el horario. Las dos primeras impiden aprobar',
    enum: ['DOCENTE_NO_DISPONIBLE', 'CURSO_FUERA_DEL_GRADO', 'HORAS_MODIFICADAS'],
    enumName: 'CodigoAdvertencia',
  })
  codigo: CodigoAdvertencia;

  @ApiProperty({
    description: 'Texto para mostrar al usuario',
    example: 'Carlos Mendoza ya no se encuentra disponible; cambie el docente de Matemática',
  })
  mensaje: string;

  @ApiProperty({
    description: 'Curso afectado (UUID)',
    format: 'uuid',
    example: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  })
  componenteId: string;

  @ApiPropertyOptional({
    description: 'Docente afectado, cuando el aviso es de un docente (UUID)',
    format: 'uuid',
    example: '3f1b6a52-8c0e-4d7a-9b1e-2a6c5d4e7f80',
  })
  docenteId?: string;
}
