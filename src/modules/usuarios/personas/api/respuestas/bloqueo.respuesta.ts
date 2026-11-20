import { ApiProperty } from '@nestjs/swagger';
import { estado_cuenta } from '@prisma/client';
import { MotivoBloqueo, type AccionBloqueo } from '../../dominio/tipos/bloqueo.types.js';
import { CodigoAdvertencia } from '../../dominio/tipos/roles.types.js';

/** @description Qué puede hacerse con la cuenta de una persona y, si no se puede, por qué. */
export class VistaBloqueoRespuesta {
  @ApiProperty({ description: 'La persona tiene cuenta de acceso' })
  tieneCuenta: boolean;

  @ApiProperty({
    description: 'Estado de la cuenta; null si no tiene',
    enum: estado_cuenta,
    enumName: 'estado_cuenta',
    nullable: true,
  })
  estadoCuenta: estado_cuenta | null;

  @ApiProperty({
    description:
      'Acción que corresponde: BLOQUEAR si la cuenta está activa o pendiente, DESBLOQUEAR si está bloqueada; null si no tiene cuenta o está inactiva',
    enum: ['BLOQUEAR', 'DESBLOQUEAR'],
    nullable: true,
  })
  accion: AccionBloqueo | null;

  @ApiProperty({ description: 'La acción se puede hacer ahora mismo' })
  permitido: boolean;

  @ApiProperty({
    description: 'Motivo por el que no se puede; null si se puede',
    enum: MotivoBloqueo,
    enumName: 'MotivoBloqueo',
    nullable: true,
  })
  motivo: MotivoBloqueo | null;

  @ApiProperty({
    description: 'Bloquearla dejaría al colegio sin Director activo; se avisa antes de confirmar',
  })
  avisaSinDirector: boolean;
}

/** @description Resultado de bloquear una cuenta. */
export class ResultadoBloquearRespuesta {
  @ApiProperty({
    description: 'Estado en que quedó la cuenta',
    enum: estado_cuenta,
    enumName: 'estado_cuenta',
  })
  estadoCuenta: estado_cuenta;

  @ApiProperty({
    description: 'Avisos que no impidieron el bloqueo',
    enum: CodigoAdvertencia,
    enumName: 'CodigoAdvertencia',
    isArray: true,
  })
  advertencias: CodigoAdvertencia[];
}

/** @description Resultado de desbloquear una cuenta. */
export class ResultadoDesbloquearRespuesta {
  @ApiProperty({
    description:
      'Estado al que volvió la cuenta: ACTIVA, o PENDIENTE si nunca cambió ni usó su contraseña temporal',
    enum: estado_cuenta,
    enumName: 'estado_cuenta',
  })
  estadoCuenta: estado_cuenta;
}
