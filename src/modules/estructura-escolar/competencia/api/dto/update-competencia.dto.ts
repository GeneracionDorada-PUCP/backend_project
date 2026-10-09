import { PartialType } from '@nestjs/swagger';
import { CreateCompetenciaDto } from './create-competencia.dto.js';
import { DatosActualizacionCompetencia } from '../../dominio/competencia.types.js';

export class UpdateCompetenciaDto
  extends PartialType(CreateCompetenciaDto)
  implements DatosActualizacionCompetencia {}
