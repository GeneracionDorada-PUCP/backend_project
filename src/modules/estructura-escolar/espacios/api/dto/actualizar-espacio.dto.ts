import { PartialType } from '@nestjs/swagger';
import { CrearEspacioDto } from './crear-espacio.dto.js';

/** @description Cambios a un espacio: todos los campos son opcionales y los que faltan se conservan. */
export class ActualizarEspacioDto extends PartialType(CrearEspacioDto) {}
