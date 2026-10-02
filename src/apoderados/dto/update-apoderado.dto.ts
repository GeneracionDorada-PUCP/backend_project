import { PartialType } from '@nestjs/mapped-types';
import { CreateApoderadoDto } from './create-apoderado.dto.js';

export class UpdateApoderadoDto extends PartialType(CreateApoderadoDto) {}
