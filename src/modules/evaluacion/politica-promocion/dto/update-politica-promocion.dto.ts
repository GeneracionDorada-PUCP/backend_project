import { PartialType } from '@nestjs/mapped-types';
import { CreatePoliticaPromocionDto } from './create-politica-promocion.dto.js';

export class UpdatePoliticaPromocionDto extends PartialType(CreatePoliticaPromocionDto) {}
