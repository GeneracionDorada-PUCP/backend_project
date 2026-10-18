import { ApiProperty } from '@nestjs/swagger';
import type { EstadoCurso } from '../../dominio/tipos/horario.types.js';

/**
 * @description Avance de un curso frente a las horas semanales que le corresponden.
 */
export class AvanceCursoRespuesta {
  @ApiProperty({
    description: 'Identificador del curso (UUID)',
    example: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  })
  componenteId: string;

  @ApiProperty({ description: 'Nombre del curso', example: 'Álgebra y Trigonometría' })
  nombre: string;

  @ApiProperty({
    description: 'Horas pedagógicas semanales que debe tener el curso; null si no están definidas',
    example: 4,
    nullable: true,
  })
  horasRequeridas: number | null;

  @ApiProperty({ description: 'Horas pedagógicas ya colocadas en el horario', example: 2 })
  horasAsignadas: number;

  @ApiProperty({
    description: 'Docente asignado al curso en este horario; null si aún no hay clases',
    nullable: true,
    example: '3f1b6a52-8c0e-4d7a-9b1e-2a6c5d4e7f80',
  })
  docenteId: string | null;

  @ApiProperty({
    description:
      'COMPLETO si las horas coinciden con las requeridas; INCOMPLETO si faltan; EXCEDIDO si sobran; SIN_HORAS_DEFINIDAS si el curso no tiene horas semanales (impide aprobar)',
    enum: ['COMPLETO', 'INCOMPLETO', 'EXCEDIDO', 'SIN_HORAS_DEFINIDAS'],
    enumName: 'EstadoCurso',
  })
  estado: EstadoCurso;
}
