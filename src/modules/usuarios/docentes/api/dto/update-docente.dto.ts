import { PartialType } from '@nestjs/swagger';
import { DatosActualizacionDocente } from '../../dominio/docente.types.js';
import { CreateDocenteDto } from './create-docente.dto.js';

/**
 * @description DTO para la actualización parcial de un docente
 */
export class UpdateDocenteDto
  extends PartialType(CreateDocenteDto)
  implements DatosActualizacionDocente {}
