import { PartialType } from '@nestjs/swagger';
import { CreateInstitucionDto } from './create-institucion.dto.js';
import { DatosActualizacionInstitucion } from '../../dominio/institucion.types.js';

export class UpdateInstitucionDto
  extends PartialType(CreateInstitucionDto)
  implements DatosActualizacionInstitucion {}
