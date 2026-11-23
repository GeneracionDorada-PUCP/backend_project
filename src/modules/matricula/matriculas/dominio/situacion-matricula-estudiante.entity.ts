import { ApiProperty } from '@nestjs/swagger';
import { AccionMatriculaEstudiante } from './matricula-estudiante.js';

/**
 * @description Matrícula vigente de un estudiante en un año abierto
 */
export class MatriculaVigenteEntity {
  @ApiProperty()
  anioEscolarId: string;

  @ApiProperty({ example: 2026 })
  anio: number;

  @ApiProperty({ example: '1.º de secundaria', nullable: true })
  grado: string | null;
}

/**
 * @description Qué acción de matrícula corresponde a un estudiante registrado en Personal
 * Administrativo: iniciarla, agregar la del otro año abierto o ninguna
 */
export class SituacionMatriculaEstudianteEntity {
  @ApiProperty()
  estudianteId: string;

  @ApiProperty({ enum: AccionMatriculaEstudiante })
  accion: AccionMatriculaEstudiante;

  @ApiProperty({ type: [MatriculaVigenteEntity] })
  matriculas: MatriculaVigenteEntity[];
}

/**
 * @description Matrícula iniciada para un estudiante ya registrado (flujo de admisión)
 */
export class MatriculaIniciadaEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty({ example: '1.º de secundaria' })
  grado: string;
}
