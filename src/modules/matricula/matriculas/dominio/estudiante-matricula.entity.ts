import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Estudiante resumido de la matrícula
 */
export class EstudianteMatriculaEntity {
  @ApiProperty({ description: 'ID del estudiante (UUID)' })
  id: string;

  @ApiProperty({ description: 'Código del estudiante', example: 'EST-2027-76543210' })
  codigoEstudiante: string;

  @ApiProperty({ description: 'Nombres' })
  nombres: string;

  @ApiProperty({ description: 'Apellido paterno' })
  apellidoPaterno: string;

  @ApiPropertyOptional({ description: 'Apellido materno', nullable: true })
  apellidoMaterno: string | null;

  @ApiProperty({ description: 'DNI' })
  dni: string;
}
