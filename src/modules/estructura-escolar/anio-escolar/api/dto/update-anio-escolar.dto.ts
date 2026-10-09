import { PartialType } from '@nestjs/swagger';
import { CreateAnioEscolarDto } from './create-anio-escolar.dto.js';
import { DatosActualizacionAnioEscolar } from '../../dominio/anio-escolar.types.js';

export class UpdateAnioEscolarDto
  extends PartialType(CreateAnioEscolarDto)
  implements DatosActualizacionAnioEscolar {}
