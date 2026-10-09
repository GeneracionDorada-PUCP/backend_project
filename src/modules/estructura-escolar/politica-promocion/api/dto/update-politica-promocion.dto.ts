import { PartialType } from '@nestjs/swagger';
import { CreatePoliticaPromocionDto } from './create-politica-promocion.dto.js';
import { DatosActualizacionPoliticaPromocion } from '../../dominio/politica-promocion.types.js';

export class UpdatePoliticaPromocionDto
  extends PartialType(CreatePoliticaPromocionDto)
  implements DatosActualizacionPoliticaPromocion {}
