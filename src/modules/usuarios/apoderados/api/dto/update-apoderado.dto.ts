import { PartialType } from '@nestjs/swagger';
import { DatosActualizacionApoderado } from '../../dominio/apoderado.types.js';
import { CreateApoderadoDto } from './create-apoderado.dto.js';

export class UpdateApoderadoDto
  extends PartialType(CreateApoderadoDto)
  implements DatosActualizacionApoderado {}
