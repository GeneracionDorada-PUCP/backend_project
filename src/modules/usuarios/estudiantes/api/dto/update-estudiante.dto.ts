import { PartialType } from '@nestjs/swagger';
import { DatosActualizacionEstudiante } from '../../dominio/estudiante.types.js';
import { BaseEstudianteDto } from './base-estudiante.dto.js';

export class UpdateEstudianteDto
  extends PartialType(BaseEstudianteDto)
  implements DatosActualizacionEstudiante {}
