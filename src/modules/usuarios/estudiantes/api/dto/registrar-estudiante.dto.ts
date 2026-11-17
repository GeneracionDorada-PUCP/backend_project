import { MAXIMO_APODERADOS } from '../../../vinculos/api/dto/vinculos.dto.js';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import {
  EstudianteNuevoDto,
  VinculoConApoderadoDto,
} from '../../../vinculos/api/dto/vinculos.dto.js';

/** Máximo de apoderados de un estudiante en una sola solicitud. */

/**
 * @description Cuerpo del alta de un estudiante: sus datos y de uno a seis apoderados, existentes o
 * nuevos, con su parentesco y el principal. Que haya al menos uno y un solo principal lo comprueba el servicio.
 */
export class RegistrarEstudianteDto {
  @ApiProperty({ type: EstudianteNuevoDto })
  @ValidateNested()
  @Type(() => EstudianteNuevoDto)
  estudiante: EstudianteNuevoDto;

  @ApiProperty({ type: VinculoConApoderadoDto, isArray: true })
  @IsArray({ message: 'apoderados debe ser un arreglo' })
  @ArrayMaxSize(MAXIMO_APODERADOS, {
    message: `Un estudiante admite como máximo ${MAXIMO_APODERADOS} apoderados`,
  })
  @ValidateNested({ each: true })
  @Type(() => VinculoConApoderadoDto)
  apoderados: VinculoConApoderadoDto[];
}
