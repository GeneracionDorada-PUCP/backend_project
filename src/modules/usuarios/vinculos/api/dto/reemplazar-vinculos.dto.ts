import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { MAXIMO_APODERADOS } from '../../../roles/api/dto/registrar-estudiante.dto.js';
import { VinculoConApoderadoDto, VinculoConEstudianteDto } from './vinculos.dto.js';

/** Máximo de estudiantes a cargo de un apoderado en una sola edición. */
export const MAXIMO_ESTUDIANTES_A_CARGO = 20;

/**
 * @description Cuerpo de la edición de los apoderados de un estudiante: el conjunto final, con los que se
 * conservan (por su id), los nuevos y el parentesco y el principal de cada uno. Que haya al menos uno y un
 * solo principal lo comprueba el servicio.
 */
export class ReemplazarApoderadosDto {
  @ApiProperty({ type: VinculoConApoderadoDto, isArray: true })
  @IsArray({ message: 'apoderados debe ser un arreglo' })
  @ArrayMaxSize(MAXIMO_APODERADOS, {
    message: `Un estudiante admite como máximo ${MAXIMO_APODERADOS} apoderados`,
  })
  @ValidateNested({ each: true })
  @Type(() => VinculoConApoderadoDto)
  apoderados: VinculoConApoderadoDto[];
}

/**
 * @description Cuerpo de la edición de los estudiantes a cargo de un apoderado: el conjunto final, con los
 * que se conservan (por su id), los existentes que se agregan y los nuevos. Puede ir vacío si el apoderado
 * no tenía ninguno; si ya tenía, el servicio exige conservar al menos uno.
 */
export class ReemplazarEstudiantesDto {
  @ApiProperty({ type: VinculoConEstudianteDto, isArray: true })
  @IsArray({ message: 'estudiantes debe ser un arreglo' })
  @ArrayMaxSize(MAXIMO_ESTUDIANTES_A_CARGO, {
    message: `Un apoderado admite como máximo ${MAXIMO_ESTUDIANTES_A_CARGO} estudiantes en una edición`,
  })
  @ValidateNested({ each: true })
  @Type(() => VinculoConEstudianteDto)
  estudiantes: VinculoConEstudianteDto[];
}
