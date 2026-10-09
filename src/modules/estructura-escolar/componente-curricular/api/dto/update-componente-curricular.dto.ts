import { PartialType } from '@nestjs/swagger';
import { CreateComponenteCurricularDto } from './create-componente-curricular.dto.js';
import { DatosActualizacionComponenteCurricular } from '../../dominio/componente-curricular.types.js';

export class UpdateComponenteCurricularDto
  extends PartialType(CreateComponenteCurricularDto)
  implements DatosActualizacionComponenteCurricular {}
