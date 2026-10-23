import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';
import { FilaProcesoMatriculaEntity } from '../../matriculas/dominio/fila-proceso-matricula.entity.js';

/**
 * @description Situación de un hijo del apoderado en el proceso de matrícula del año
 */
export class RepresentadoMatriculaEntity extends FilaProcesoMatriculaEntity {
  @ApiProperty({ enum: parentesco })
  parentesco: parentesco;

  @ApiProperty({ description: 'La familia puede iniciar o corregir la matrícula ahora' })
  puedeIniciar: boolean;

  @ApiPropertyOptional({ nullable: true, description: 'Por qué no puede iniciar la matrícula' })
  motivoNoDisponible: string | null;

  @ApiProperty({ type: [String], description: 'Impedimentos administrativos (deudas vencidas)' })
  impedimentos: string[];

  @ApiPropertyOptional({ nullable: true, description: 'Observación del colegio a corregir' })
  observacion: string | null;
}

/**
 * @description Proceso de matrícula del año visto por la familia
 */
export class MatriculaFamiliaEntity {
  @ApiProperty()
  anioEscolarId: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty({ description: 'Se pueden inscribir estudiantes nuevos (hay tarifas y grados)' })
  admisionHabilitada: boolean;

  @ApiProperty({ type: [RepresentadoMatriculaEntity] })
  representados: RepresentadoMatriculaEntity[];
}
