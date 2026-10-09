import { PartialType } from '@nestjs/swagger';
import { CreateDocenteComponenteDto } from './create-docente-componente.dto.js';
import { DatosActualizacionDocenteComponente } from '../../dominio/docente-componente.types.js';

export class UpdateDocenteComponenteDto
  extends PartialType(CreateDocenteComponenteDto)
  implements DatosActualizacionDocenteComponente {}
