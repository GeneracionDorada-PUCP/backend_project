import { PartialType } from '@nestjs/swagger';
import { CreateAsignacionCursoDto } from './create-asignacion-curso.dto.js';
import { DatosActualizacionAsignacionCurso } from '../../dominio/asignacion-curso.types.js';

export class UpdateAsignacionCursoDto
  extends PartialType(CreateAsignacionCursoDto)
  implements DatosActualizacionAsignacionCurso {}
