import { PartialType } from '@nestjs/mapped-types';
import { CreatePeriodoAcademicoDto } from './create-periodo-academico.dto.js';

export class UpdatePeriodoAcademicoDto extends PartialType(CreatePeriodoAcademicoDto) { }
