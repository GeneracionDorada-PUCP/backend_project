import { Injectable } from '@nestjs/common';
import { estado_cuenta, Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import {
  RepositorioBloqueo,
  type ResultadoAplicacionBloqueo,
} from '../dominio/puertos/repositorio-bloqueo.js';
import { evaluarBloqueo, estadoAlDesbloquear } from '../dominio/reglas/validar-bloqueo.js';
import {
  MotivoBloqueo,
  type AccionBloqueo,
  type SituacionCuenta,
} from '../dominio/tipos/bloqueo.types.js';
import { contarActivas, tomarCandadoDeRoles } from './repositorio-roles.prisma.js';

/** Persona con los datos de su cuenta que el bloqueo necesita, incluidos sus roles. */
const SELECCION_PERSONA_BLOQUEO = {
  id: true,
  nombres: true,
  apellido_paterno: true,
  apellido_materno: true,
  cuenta_usuario: {
    select: {
      id: true,
      estado: true,
      contrasena_cambiada_en: true,
      ultimo_acceso: true,
      cuenta_rol: { select: { rol: { select: { nombre: true } } } },
    },
  },
} satisfies Prisma.personaSelect;

/** Lo que la lectura de la situación necesita del cliente, sea el servicio o una transacción. */
type ClienteDeLectura = Pick<Prisma.TransactionClient, 'persona' | 'cuenta_usuario'>;

type PersonaLeida = Prisma.personaGetPayload<{ select: typeof SELECCION_PERSONA_BLOQUEO }>;

/** Armar la situación de la persona a partir de lo leído y de los conteos de otras cuentas activas. */
function aSituacion(
  persona: PersonaLeida,
  actorCuentaId: string,
  [administradores, directores]: readonly [number, number],
): SituacionCuenta {
  const cuenta = persona.cuenta_usuario;
  const roles = new Set(cuenta?.cuenta_rol.map((vinculo) => vinculo.rol.nombre));
  return {
    personaId: persona.id,
    nombre: [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
      .filter(Boolean)
      .join(' '),
    cuentaId: cuenta?.id ?? null,
    estado: cuenta?.estado ?? null,
    contrasenaCambiadaEn: cuenta?.contrasena_cambiada_en ?? null,
    ultimoAcceso: cuenta?.ultimo_acceso ?? null,
    esLaPropiaCuenta: cuenta !== null && cuenta.id === actorCuentaId,
    esAdministrador: roles.has(Rol.ADMINISTRADOR),
    esDirector: roles.has(Rol.DIRECTOR),
    administradoresActivosOtros: administradores,
    directoresActivosOtros: directores,
  };
}

/** Lee la persona y arma su situación; sin cuenta no se cuentan administradores ni directores. */
async function leerSituacion(
  cliente: ClienteDeLectura,
  personaId: string,
  actorCuentaId: string,
): Promise<SituacionCuenta | null> {
  const persona = await cliente.persona.findFirst({
    where: { id: personaId, fecha_eliminacion: null },
    select: SELECCION_PERSONA_BLOQUEO,
  });
  if (persona === null) {
    return null;
  }

  const cuentaId = persona.cuenta_usuario?.id;
  const conteos: readonly [number, number] =
    cuentaId === undefined
      ? [0, 0]
      : await Promise.all([
          contarActivas(cliente, Rol.ADMINISTRADOR, cuentaId),
          contarActivas(cliente, Rol.DIRECTOR, cuentaId),
        ]);
  return aSituacion(persona, actorCuentaId, conteos);
}

/** Escribe el estado nuevo; al desbloquear deja además los intentos fallidos y el bloqueo temporal en cero. */
async function escribirEstado(
  tx: Pick<Prisma.TransactionClient, 'cuenta_usuario'>,
  cuentaId: string,
  estado: estado_cuenta,
  accion: AccionBloqueo,
): Promise<void> {
  await tx.cuenta_usuario.update({
    where: { id: cuentaId },
    data: {
      estado,
      ...(accion === 'DESBLOQUEAR' ? { intentos_fallidos: 0, bloqueado_hasta: null } : {}),
      fecha_modificacion: new Date(),
    },
  });
}

/**
 * @description Adaptador Prisma del bloqueo de cuentas. Escribe con el mismo candado que los cambios de roles,
 * porque bloquear a un administrador y quitarle el rol comparten la condición de no dejar al sistema sin
 * administrador activo.
 */
@Injectable()
export class RepositorioBloqueoPrisma implements RepositorioBloqueo {
  constructor(private readonly prisma: PrismaService) {}

  situacionDe(personaId: string, actorCuentaId: string): Promise<SituacionCuenta | null> {
    return leerSituacion(this.prisma, personaId, actorCuentaId);
  }

  aplicar(
    personaId: string,
    actorCuentaId: string,
    accion: AccionBloqueo,
  ): Promise<ResultadoAplicacionBloqueo | null> {
    // READ COMMITTED de forma explícita: cada lectura debe tomar su instantánea después de esperar el candado.
    return this.prisma.$transaction(
      async (tx) => {
        await tomarCandadoDeRoles(tx);
        const situacion = await leerSituacion(tx, personaId, actorCuentaId);
        if (situacion === null) {
          return null;
        }

        const resultado = evaluarBloqueo(situacion, accion);
        if (!resultado.permitido || situacion.cuentaId === null) {
          return {
            aplicado: false,
            motivo: resultado.permitido ? MotivoBloqueo.SIN_CUENTA : resultado.motivo,
          };
        }

        const estado =
          accion === 'BLOQUEAR' ? estado_cuenta.BLOQUEADA : estadoAlDesbloquear(situacion);
        await escribirEstado(tx, situacion.cuentaId, estado, accion);
        return { aplicado: true, estado, advertencias: resultado.advertencias };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
