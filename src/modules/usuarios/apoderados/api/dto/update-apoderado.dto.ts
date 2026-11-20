import { PartialType } from '@nestjs/swagger';
import { DatosActualizacionApoderado } from '../../dominio/apoderado.types.js';
import { BaseApoderadoDto } from './base-apoderado.dto.js';

export class UpdateApoderadoDto
  extends PartialType(BaseApoderadoDto)
  implements DatosActualizacionApoderado {}
