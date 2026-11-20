import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoProcesoMatricula } from './estado-proceso.js';

/**
 * @description Resultado de registrar o revertir el retiro de un estudiante (AD-H01 / AD-H14)
 */
export class ResultadoRetiroEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty({ enum: EstadoProcesoMatricula })
  estado: EstadoProcesoMatricula;

  @ApiPropertyOptional({ nullable: true })
  fechaRetiro: Date | null;

  @ApiPropertyOptional({ nullable: true })
  motivoRetiro: string | null;

  @ApiProperty({ description: 'Pensiones y actividades congeladas o restauradas', example: 3 })
  obligacionesAfectadas: number;

  @ApiProperty({ description: 'Deuda anterior al retiro que aún debe liquidarse', example: 420 })
  deudaPendiente: number;

  @ApiProperty({
    description: 'Matrículas del año siguiente sin pagar que se anularon por el retiro',
    example: 0,
  })
  matriculasSiguientesAnuladas: number;
}

/**
 * @description Matrícula por continuidad iniciada desde el panel del administrador (AD-H01)
 */
export class ContinuidadIniciadaEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty()
  estudianteId: string;

  @ApiProperty({ example: '2.º de secundaria' })
  gradoDestino: string;

  @ApiProperty({ example: true, description: 'Repite el grado según el resultado académico' })
  repite: boolean;
}
