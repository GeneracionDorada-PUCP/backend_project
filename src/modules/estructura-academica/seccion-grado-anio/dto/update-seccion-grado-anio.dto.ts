import { PartialType } from '@nestjs/swagger';
import { CreateSeccionGradoAnioDto } from './create-seccion-grado-anio.dto.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description DTO para actualización parcial de los datos de una sección existente
 */
export class UpdateSeccionGradoAnioDto extends PartialType(
  CreateSeccionGradoAnioDto,
) {}
