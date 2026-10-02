import { PartialType } from '@nestjs/mapped-types';
import { CreateSeccionGradoAnioDto } from './create-seccion-grado-anio.dto.js';

export class UpdateSeccionGradoAnioDto extends PartialType(CreateSeccionGradoAnioDto) {}
