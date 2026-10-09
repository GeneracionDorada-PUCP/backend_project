import { PartialType } from '@nestjs/swagger';
import { CreateComponenteGradoDto } from './create-componente-grado.dto.js';
import { DatosActualizacionComponenteGrado } from '../../dominio/componente-grado.types.js';

export class UpdateComponenteGradoDto
  extends PartialType(CreateComponenteGradoDto)
  implements DatosActualizacionComponenteGrado {}
