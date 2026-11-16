import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { estado_cuenta } from '@prisma/client';
import { Rol, type RolTipo } from '../../../../common/constants/roles.constants.js';
import {
  RepositorioRoles,
  type CambioDeRoles,
  type EstadoPersonaRoles,
} from '../dominio/puertos/repositorio-roles.js';
import {
  calcularOpciones,
  validarCambioDeRoles,
} from '../dominio/reglas/validar-cambio-de-roles.js';
import {
  CODIGO_CAMBIO_ROLES_RECHAZADO,
  MENSAJE_CAMBIO_ROLES_RECHAZADO,
  type CodigoAdvertencia,
  type OpcionRol,
  type PerfilGestionado,
  type Rechazo,
  type ResultadoCambio,
} from '../dominio/tipos/roles.types.js';

const MENSAJE_SIN_CUENTA =
  'La persona todavía no tiene cuenta de acceso. Genere sus credenciales primero.';
const MENSAJE_PERSONA_INEXISTENTE = 'No se encontró a la persona';

/** Roles de una persona con la situación de cada uno para la ventana de gestión. */
export interface VistaRolesPersona {
  personaId: string;
  nombre: string;
  tieneCuenta: boolean;
  correoAcceso: string | null;
  estadoCuenta: estado_cuenta | null;
  roles: RolTipo[];
  opciones: OpcionRol[];
  /** Directores activos sin contar a esta persona, para avisar antes de guardar. */
  directoresActivosOtros: number;
  /** Ids de los cursos del perfil de docente dado de baja, para pre-marcarlos al reactivarlo; vacío si no hay. */
  cursosAnteriores: string[];
}

/** Roles que quedaron tras el cambio, los avisos que no impidieron guardarlo y los perfiles que se activaron o dieron de baja. */
export interface ResultadoFijarRoles {
  roles: RolTipo[];
  advertencias: CodigoAdvertencia[];
  perfilesActivados: PerfilGestionado[];
  perfilesDadosDeBaja: PerfilGestionado[];
}

/**
 * Diferencia que hay que escribir. Solo se activa el perfil de un rol que se agrega (uno que la cuenta ya
 * tenía suelto no crea perfil) y los cursos viajan solo si se activa el perfil de docente.
 */
function armarCambio(
  actuales: readonly RolTipo[],
  resultado: ResultadoCambio,
  cursosIds: readonly string[],
): CambioDeRoles {
  const agregar = resultado.roles.filter((rol) => !actuales.includes(rol));
  const perfilesAActivar = resultado.perfilesAActivar.filter((perfil) => agregar.includes(perfil));
  return {
    agregar,
    quitar: actuales.filter((rol) => !resultado.roles.includes(rol)),
    perfilesAActivar,
    perfilesADarDeBaja: resultado.perfilesADarDeBaja,
    cursosIds: perfilesAActivar.includes(Rol.DOCENTE) ? cursosIds : [],
  };
}

/** Rechazo tal como viaja en el 422: la cantidad solo aparece cuando el motivo es un conteo. */
function aDetalle({ rol, motivo, cantidad }: Rechazo): Rechazo {
  return cantidad === undefined ? { rol, motivo } : { rol, motivo, cantidad };
}

/**
 * @description Casos de uso de gestión de roles de una persona: consultar su estado y fijar el conjunto
 * de roles que debe tener su cuenta. Las reglas viven en el dominio; aquí solo se orquesta.
 */
@Injectable()
export class GestionRolesService {
  constructor(private readonly repositorio: RepositorioRoles) {}

  /** Estado de los roles de la persona; sin cuenta, los cuatro roles gestionables quedan no editables. */
  async obtenerEstado(personaId: string, actorCuentaId: string): Promise<VistaRolesPersona> {
    const estado = await this.leerPersona(personaId, actorCuentaId);
    const { contexto } = estado;
    const tieneCuenta = estado.cuentaId !== null;
    const opciones = calcularOpciones(contexto).map((opcion) =>
      tieneCuenta
        ? opcion
        : {
            ...opcion,
            marcado: false,
            tienePerfil: false,
            editable: false,
            motivo: null,
            cantidad: null,
          },
    );

    return {
      personaId: estado.personaId,
      nombre: estado.nombre,
      tieneCuenta,
      correoAcceso: estado.correoAcceso,
      estadoCuenta: estado.estadoCuenta,
      roles: tieneCuenta ? [...contexto.rolesActuales] : [],
      opciones,
      directoresActivosOtros: contexto.directoresActivosOtros,
      cursosAnteriores: tieneCuenta ? estado.cursosAnteriores : [],
    };
  }

  /**
   * Deja a la cuenta con los roles solicitados. Rechaza con 422 si alguna regla se incumple y, si no,
   * aplica solo la diferencia en una transacción; Tutor y Estudiante nunca forman parte de ella porque
   * el dominio los conserva en los roles finales cuando la cuenta ya los tiene.
   * Los rechazos se miran primero: con alguno, el resultado del dominio no se usa y no se escribe nada.
   * Solo se activa (crea o reactiva) el perfil de un rol que se **agrega**: un rol que la cuenta ya
   * tenía suelto, sin perfil vigente, no crea un perfil como efecto de guardar otro cambio. Los cursos
   * elegidos solo viajan si se activa el perfil de docente.
   */
  async fijarRoles(
    personaId: string,
    roles: readonly RolTipo[],
    actorCuentaId: string,
    cursosIds: readonly string[] = [],
  ): Promise<ResultadoFijarRoles> {
    const estado = await this.leerPersona(personaId, actorCuentaId);
    if (estado.cuentaId === null) {
      throw new ConflictException(MENSAJE_SIN_CUENTA);
    }

    const resultado = validarCambioDeRoles(roles, estado.contexto);
    if (resultado.rechazos.length > 0) {
      throw new UnprocessableEntityException({
        message: MENSAJE_CAMBIO_ROLES_RECHAZADO,
        codigo: CODIGO_CAMBIO_ROLES_RECHAZADO,
        detalle: resultado.rechazos.map(aDetalle),
      });
    }

    const cambio = armarCambio(estado.contexto.rolesActuales, resultado, cursosIds);
    await this.repositorio.aplicarRoles(estado.cuentaId, personaId, cambio);

    return {
      roles: resultado.roles,
      advertencias: resultado.advertencias,
      perfilesActivados: [...cambio.perfilesAActivar],
      perfilesDadosDeBaja: [...cambio.perfilesADarDeBaja],
    };
  }

  /** Una sola lectura del puerto; la persona inexistente o eliminada responde 404. */
  private async leerPersona(personaId: string, actorCuentaId: string): Promise<EstadoPersonaRoles> {
    const estado = await this.repositorio.contextoDePersona(personaId, actorCuentaId);
    if (estado === null) {
      throw new NotFoundException(MENSAJE_PERSONA_INEXISTENTE);
    }
    return estado;
  }
}
