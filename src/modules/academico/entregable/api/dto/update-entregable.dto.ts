import { PartialType } from '@nestjs/swagger';
import { CreateEntregableDto } from './create-entregable.dto.js';
import { DatosActualizacionEntregable } from '../../dominio/entregable.types.js';

export class UpdateEntregableDto
  extends PartialType(CreateEntregableDto)
  implements DatosActualizacionEntregable {}
