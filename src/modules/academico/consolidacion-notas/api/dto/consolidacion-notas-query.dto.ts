import { IsUUID } from 'class-validator';

export class ConsolidacionNotasQueryDto {
  @IsUUID('4') asignacionCursoId!: string;
  @IsUUID('4') periodoAcademicoId!: string;
}
