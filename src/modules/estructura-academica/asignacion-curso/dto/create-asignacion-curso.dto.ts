import { IsUUID, IsNotEmpty } from 'class-validator';

export class CreateAsignacionCursoDto {
  @IsUUID()
  @IsNotEmpty()
  horario_id: string;

  @IsUUID()
  @IsNotEmpty()
  componente_curricular_id: string;

  @IsUUID()
  @IsNotEmpty()
  docente_id: string;
}
