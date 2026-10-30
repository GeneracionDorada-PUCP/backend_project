import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';
import type { DatosRegistroCompetenciaExigible } from '../../dominio/competencias-exigibles.types.js';

export class CreateCompetenciaExigibleDto implements DatosRegistroCompetenciaExigible {
  @ApiProperty()
  @IsUUID('4')
  componenteCurricularId!: string;

  @ApiProperty()
  @IsUUID('4')
  gradoId!: string;

  @ApiProperty()
  @IsUUID('4')
  competenciaId!: string;

  @ApiProperty({ description: 'Ciclo curricular aplicable, igual al de la competencia' })
  @IsNotEmpty()
  cicloAplicable!: string;
}
