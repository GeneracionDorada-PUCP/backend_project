import { PartialType } from '@nestjs/swagger';
import { CreateHorarioDto } from './create-horario.dto.js';
import { DatosActualizacionHorario } from '../../dominio/horario.types.js';

export class UpdateHorarioDto
  extends PartialType(CreateHorarioDto)
  implements DatosActualizacionHorario {}
