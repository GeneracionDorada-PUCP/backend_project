import { IsUUID } from 'class-validator';

export class CoberturaExoneracionDto {
  @IsUUID('4')
  matriculaId!: string;

  @IsUUID('4')
  entregableId!: string;

  @IsUUID('4')
  periodoAcademicoId!: string;
}
