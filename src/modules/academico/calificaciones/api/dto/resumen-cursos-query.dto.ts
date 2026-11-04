import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** Año escolar y bimestre para los que se resume el avance de los cursos del docente. */
export class ResumenCursosQueryDto {
  @ApiProperty({ description: 'ID del año escolar' })
  @IsUUID('4')
  anioEscolarId!: string;

  @ApiProperty({ description: 'ID del periodo académico del año' })
  @IsUUID('4')
  periodoAcademicoId!: string;
}
