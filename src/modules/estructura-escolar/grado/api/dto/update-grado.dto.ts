import { PartialType } from '@nestjs/swagger';
import { CreateGradoDto } from './create-grado.dto.js';
import { DatosActualizacionGrado } from '../../dominio/grado.types.js';

export class UpdateGradoDto
  extends PartialType(CreateGradoDto)
  implements DatosActualizacionGrado {}
