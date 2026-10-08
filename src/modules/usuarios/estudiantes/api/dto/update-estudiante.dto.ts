import { PartialType } from '@nestjs/swagger';
import { DatosActualizacionEstudiante } from '../../dominio/estudiante.types.js';
import { CreateEstudianteDto } from './create-estudiante.dto.js';

export class UpdateEstudianteDto
  extends PartialType(CreateEstudianteDto)
  implements DatosActualizacionEstudiante {}
