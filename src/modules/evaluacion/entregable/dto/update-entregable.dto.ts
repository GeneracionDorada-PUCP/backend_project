import { PartialType } from '@nestjs/mapped-types';
import { CreateEntregableDto } from './create-entregable.dto.js';

export class UpdateEntregableDto extends PartialType(CreateEntregableDto) {}
