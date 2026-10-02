import { PartialType } from '@nestjs/mapped-types';
import { CreateInstitucionDto } from './create-institucion.dto.js';

export class UpdateInstitucionDto extends PartialType(CreateInstitucionDto) { }
