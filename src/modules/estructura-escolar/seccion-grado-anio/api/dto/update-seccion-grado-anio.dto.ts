import { PartialType } from '@nestjs/swagger';
import { CreateSeccionGradoAnioDto } from './create-seccion-grado-anio.dto.js';
import { DatosActualizacionSeccionGradoAnio } from '../../dominio/seccion-grado-anio.types.js';

/**
 * @description DTO para actualización parcial de los datos de una sección existente
 */
export class UpdateSeccionGradoAnioDto
  extends PartialType(CreateSeccionGradoAnioDto)
  implements DatosActualizacionSeccionGradoAnio {}
