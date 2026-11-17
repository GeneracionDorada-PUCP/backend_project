import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { estado_cuenta } from '@prisma/client';
import {
  RepositorioBloqueo,
  type ResultadoAplicacionBloqueo,
} from '../dominio/puertos/repositorio-bloqueo.js';
import { accionDisponible, evaluarBloqueo } from '../dominio/reglas/validar-bloqueo.js';
import {
  CODIGO_BLOQUEO_RECHAZADO,
  MotivoBloqueo,
  type AccionBloqueo,
} from '../dominio/tipos/bloqueo.types.js';
import {
  CodigoAdvertencia,
  MENSAJE_PERSONA_INEXISTENTE,
  MENSAJE_SIN_CUENTA,
} from '../dominio/tipos/roles.types.js';

/** Motivos que se responden con 422 y el código del bloqueo; el resto son conflictos de estado (409). */
const MENSAJES_422: Partial<Record<MotivoBloqueo, string>> = {
  [MotivoBloqueo.CUENTA_PROPIA]: 'No puede bloquear su propia cuenta.',
  [MotivoBloqueo.ULTIMO_ADMINISTRADOR]: 'Es el único administrador activo: no se puede bloquear.',
};

const MENSAJES_409: Partial<Record<MotivoBloqueo, string>> = {
  [MotivoBloqueo.SIN_CUENTA]: MENSAJE_SIN_CUENTA,
  [MotivoBloqueo.YA_BLOQUEADA]: 'La cuenta ya está bloqueada.',
  [MotivoBloqueo.NO_BLOQUEADA]: 'La cuenta no está bloqueada.',
};

/** Qué puede hacerse con la cuenta de una persona y, si no se puede, por qué. */
export interface VistaBloqueo {
  tieneCuenta: boolean;
  estadoCuenta: estado_cuenta | null;
  accion: AccionBloqueo | null;
  permitido: boolean;
  motivo: MotivoBloqueo | null;
  /** Bloquearla dejaría al colegio sin Director activo: se avisa antes de confirmar, sin impedirlo. */
  avisaSinDirector: boolean;
}

/** Estado en que quedó la cuenta tras bloquearla y los avisos que no impidieron hacerlo. */
export interface ResultadoBloquear {
  estadoCuenta: estado_cuenta;
  advertencias: CodigoAdvertencia[];
}

/** Estado al que volvió la cuenta tras desbloquearla. */
export interface ResultadoDesbloquear {
  estadoCuenta: estado_cuenta;
}

/** Respuesta HTTP que corresponde al motivo del rechazo. */
function excepcionDeRechazo(
  motivo: MotivoBloqueo,
): ConflictException | UnprocessableEntityException {
  const mensaje422 = MENSAJES_422[motivo];
  return mensaje422
    ? new UnprocessableEntityException({
        message: mensaje422,
        codigo: CODIGO_BLOQUEO_RECHAZADO,
        detalle: { motivo },
      })
    : new ConflictException(MENSAJES_409[motivo]);
}

/**
 * @description Casos de uso del bloqueo de cuentas: consultar qué se puede hacer con la cuenta de una persona,
 * bloquearla y desbloquearla. La regla vive en el dominio y el adaptador la vuelve a aplicar al escribir;
 * aquí solo se orquesta y se traducen los rechazos.
 */
@Injectable()
export class BloqueoCuentasService {
  constructor(private readonly repositorio: RepositorioBloqueo) {}

  async situacion(personaId: string, actorCuentaId: string): Promise<VistaBloqueo> {
    const situacion = await this.repositorio.situacionDe(personaId, actorCuentaId);
    if (situacion === null) {
      throw new NotFoundException(MENSAJE_PERSONA_INEXISTENTE);
    }

    const accion = accionDisponible(situacion);
    const evaluacion = accion === null ? null : evaluarBloqueo(situacion, accion);
    const base = {
      tieneCuenta: situacion.cuentaId !== null,
      estadoCuenta: situacion.estado,
      accion,
    };
    if (evaluacion === null) {
      return {
        ...base,
        permitido: false,
        motivo: MotivoBloqueo.SIN_CUENTA,
        avisaSinDirector: false,
      };
    }
    return evaluacion.permitido
      ? {
          ...base,
          permitido: true,
          motivo: null,
          avisaSinDirector: evaluacion.advertencias.includes(CodigoAdvertencia.SIN_DIRECTOR),
        }
      : { ...base, permitido: false, motivo: evaluacion.motivo, avisaSinDirector: false };
  }

  async bloquear(personaId: string, actorCuentaId: string): Promise<ResultadoBloquear> {
    const resultado = await this.aplicar(personaId, actorCuentaId, 'BLOQUEAR');
    return { estadoCuenta: resultado.estado, advertencias: resultado.advertencias };
  }

  async desbloquear(personaId: string, actorCuentaId: string): Promise<ResultadoDesbloquear> {
    const resultado = await this.aplicar(personaId, actorCuentaId, 'DESBLOQUEAR');
    return { estadoCuenta: resultado.estado };
  }

  /** Aplica la acción y traduce el rechazo del adaptador; devuelve el resultado solo si quedó hecha. */
  private async aplicar(
    personaId: string,
    actorCuentaId: string,
    accion: AccionBloqueo,
  ): Promise<Extract<ResultadoAplicacionBloqueo, { aplicado: true }>> {
    const resultado = await this.repositorio.aplicar(personaId, actorCuentaId, accion);
    if (resultado === null) {
      throw new NotFoundException(MENSAJE_PERSONA_INEXISTENTE);
    }
    if (!resultado.aplicado) {
      throw excepcionDeRechazo(resultado.motivo);
    }
    return resultado;
  }
}
