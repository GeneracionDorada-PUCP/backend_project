import { PartialType } from '@nestjs/swagger';
import { CreateAreaCurricularDto } from './create-area-curricular.dto.js';
import { DatosActualizacionAreaCurricular } from '../../dominio/area-curricular.types.js';

export class UpdateAreaCurricularDto
  extends PartialType(CreateAreaCurricularDto)
  implements DatosActualizacionAreaCurricular {}
