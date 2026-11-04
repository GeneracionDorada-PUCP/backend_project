import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * @fileoverview DTO de entrada para la consulta de cobertura de entregables.
 * @author Claudia Fernanda Chauca Polanco (A2) / Generación Dorada
 * @date 01/11/2026
 * @description Parámetros requeridos para evaluar la cobertura de hojas por competencia.
 */
export class ConsultarCoberturaDto {
  @ApiProperty({
    description: 'Identificador único (UUID) de la asignación docente-curso',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @IsUUID('4', { message: 'El id de la asignación debe ser un UUID válido' })
  @IsNotEmpty({ message: 'El id de la asignación es obligatorio' })
  asignacionCursoId!: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del periodo académico (bimestre)',
    example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901',
  })
  @IsUUID('4', { message: 'El id del periodo académico debe ser un UUID válido' })
  @IsNotEmpty({ message: 'El id del periodo académico es obligatorio' })
  periodoAcademicoId!: string;
}
