import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { Rol, type RolTipo } from '../../../../common/constants/roles.constants.js';
import { estadoDeCuenta, type EstadoPersona } from '../../dominio/estado-persona.js';
import {
  RepositorioRoles,
  type CambioDeRoles,
  type EstadoPersonaRoles,
} from '../dominio/puertos/repositorio-roles.js';
import {
  RepositorioPersonas,
  type CambiosDatosPersona,
  type DatosFichaPersona,
  type DatosPersonaNueva,
  type EstadoParaEdicion,
} from '../dominio/puertos/repositorio-personas.js';
import {
  RepositorioAdministrativos,
  type FilaAdministrativo,
  type FiltroAdministrativos,
} from '../dominio/puertos/repositorio-administrativos.js';
import {
  CODIGO_CAMBIO_ROLES_RECHAZADO,
  ESTADOS_CUENTA_ACTIVOS,
  MENSAJE_CAMBIO_ROLES_RECHAZADO,
  MENSAJE_PERSONA_NO_EXISTE,
  MotivoRechazo,
} from '../dominio/tipos/roles.types.js';
import {
  activarPerfiles,
  contarClasesVigentes,
  contarEstudiantesSoloConApoderado,
  darDeBajaPerfiles,
  esTutorVigente,
  exigirBajasSinBloqueo,
  validarCursos,
} from './perfiles-roles.prisma.js';

const NOMBRES_DE_ROL: readonly string[] = Object.values(Rol);

/** Lo que el conteo de cuentas activas necesita del cliente, sea el servicio o una transacción. */
type ClienteDeConteo = Pick<Prisma.TransactionClient, 'cuenta_usuario'>;

/** Persona con su cuenta, sus roles y los perfiles que la habilitan para cada rol. */
const SELECCION_PERSONA = {
  id: true,
  nombres: true,
  apellido_paterno: true,
  apellido_materno: true,
  cuenta_usuario: {
    select: {
      id: true,
      correo_acceso: true,
      estado: true,
      cuenta_rol: { select: { rol: { select: { nombre: true } } } },
    },
  },
  docente: {
    select: {
      id: true,
      fecha_eliminacion: true,
      docente_componente: { select: { componente_curricular_id: true } },
    },
  },
  apoderado: { where: { fecha_eliminacion: null }, select: { id: true }, take: 1 },
  estudiante: { where: { fecha_eliminacion: null }, select: { id: true }, take: 1 },
} satisfies Prisma.personaSelect;

/**
 * Serializa los cambios que pueden dejar al sistema sin administrador activo (quitar el rol de
 * Administrador, bloquear una cuenta): el candado se suelta solo al terminar la transacción.
 */
export async function tomarCandadoDeRoles(
  tx: Pick<Prisma.TransactionClient, '$executeRaw'>,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('usuarios.gestion_roles'))`;
}

/** Cuenta las cuentas activas con el rol, sin contar la cuenta indicada cuando se la excluye. */
export function contarActivas(
  cliente: ClienteDeConteo,
  rol: RolTipo,
  excluirCuentaId: string | null,
): Promise<number> {
  return cliente.cuenta_usuario.count({
    where: {
      ...(excluirCuentaId === null ? {} : { id: { not: excluirCuentaId } }),
      estado: { in: [...ESTADOS_CUENTA_ACTIVOS] },
      persona: { fecha_eliminacion: null },
      cuenta_rol: { some: { rol: { nombre: rol } } },
    },
  });
}

/** Columnas de la persona que necesita su ficha; el listado y la edición leen solo estas. */
const SELECCION_FICHA = {
  id: true,
  nombres: true,
  apellido_paterno: true,
  apellido_materno: true,
  dni: true,
  fecha_nacimiento: true,
  genero: true,
  telefono: true,
  direccion: true,
} satisfies Prisma.personaSelect;

/** Persona con sus perfiles vigentes; el docente dado de baja trae su fecha de eliminación. */
const SELECCION_PERFILES_VIGENTES = {
  docente: { select: { fecha_eliminacion: true } },
  apoderado: { where: { fecha_eliminacion: null }, select: { id: true }, take: 1 },
  estudiante: { where: { fecha_eliminacion: null }, select: { id: true }, take: 1 },
} satisfies Prisma.personaSelect;

/** Cuenta con los datos de su persona y los nombres de todos sus roles. */
const SELECCION_ADMINISTRATIVO = {
  id: true,
  correo_acceso: true,
  estado: true,
  persona: { select: SELECCION_FICHA },
  cuenta_rol: { select: { rol: { select: { nombre: true } } } },
} satisfies Prisma.cuenta_usuarioSelect;

/** Fila de persona leída con `SELECCION_FICHA`. */
type FilaFicha = Prisma.personaGetPayload<{ select: typeof SELECCION_FICHA }>;

/** Datos de la ficha de una persona leída con `SELECCION_FICHA`; la fecha de nacimiento sale como AAAA-MM-DD. */
function aDatosFicha(
  persona: Prisma.personaGetPayload<{ select: typeof SELECCION_FICHA }>,
): DatosFichaPersona {
  return {
    personaId: persona.id,
    nombres: persona.nombres,
    apellidoPaterno: persona.apellido_paterno,
    apellidoMaterno: persona.apellido_materno,
    dni: persona.dni,
    fechaNacimiento: persona.fecha_nacimiento.toISOString().slice(0, 10),
    genero: persona.genero,
    telefono: persona.telefono,
    direccion: persona.direccion,
  };
}

/** Aplana una cuenta leída del listado; los roles salen en el orden del sistema. */
function aFilaAdministrativo(
  cuenta: Prisma.cuenta_usuarioGetPayload<{ select: typeof SELECCION_ADMINISTRATIVO }>,
): FilaAdministrativo {
  const nombres = new Set(cuenta.cuenta_rol.map((vinculo) => vinculo.rol.nombre));
  return {
    ...aDatosFicha(cuenta.persona),
    cuentaId: cuenta.id,
    correoAcceso: cuenta.correo_acceso,
    estadoCuenta: cuenta.estado,
    // Toda fila administrativa tiene cuenta, así que siempre hay estado
    estado: estadoDeCuenta(cuenta.estado) as EstadoPersona,
    roles: Object.values(Rol).filter((rol) => nombres.has(rol)),
  };
}

/** Condición de búsqueda por texto en nombres, apellidos, DNI o correo de acceso; sin texto no filtra. */
function condicionDeBusqueda(busqueda: string | undefined): Prisma.cuenta_usuarioWhereInput {
  const texto = busqueda?.trim();
  if (!texto) {
    return {};
  }
  const coincide = { contains: texto, mode: Prisma.QueryMode.insensitive };
  return {
    OR: [
      { correo_acceso: coincide },
      { persona: { nombres: coincide } },
      { persona: { apellido_paterno: coincide } },
      { persona: { apellido_materno: coincide } },
      { persona: { dni: coincide } },
    ],
  };
}

function esRolConocido(nombre: string): nombre is RolTipo {
  return NOMBRES_DE_ROL.includes(nombre);
}

type PersonaLeida = Prisma.personaGetPayload<{ select: typeof SELECCION_PERSONA }>;

/** Conteos que se leen aparte de la persona: cuentas activas de otras personas y bloqueos de baja. */
interface ConteosDeContexto {
  administradoresActivosOtros: number;
  directoresActivosOtros: number;
  esTutorVigente: boolean;
  estudiantesSoloConEsteApoderado: number;
  clasesAsignadasVigentes: number;
}

/** Id del perfil de docente solo si está vigente (sin fecha de eliminación). */
function docenteVigenteId(persona: PersonaLeida): string | null {
  return persona.docente?.fecha_eliminacion === null ? persona.docente.id : null;
}

/** Cursos que podía enseñar el docente dado de baja, para ofrecerlos al reactivarlo; vacío si no hay uno. */
function cursosDelDocenteDeBaja(persona: PersonaLeida): string[] {
  const docente = persona.docente;
  return docente !== null && docente.fecha_eliminacion !== null
    ? docente.docente_componente.map((vinculo) => vinculo.componente_curricular_id)
    : [];
}

/** Arma el estado que el puerto devuelve a partir de la persona leída y los conteos de otras consultas. */
function aEstado(
  persona: PersonaLeida,
  actorCuentaId: string,
  conteos: ConteosDeContexto,
): EstadoPersonaRoles {
  const cuenta = persona.cuenta_usuario;
  return {
    personaId: persona.id,
    nombre: [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
      .filter(Boolean)
      .join(' '),
    cuentaId: cuenta?.id ?? null,
    correoAcceso: cuenta?.correo_acceso ?? null,
    estadoCuenta: cuenta?.estado ?? null,
    cursosAnteriores: cursosDelDocenteDeBaja(persona),
    contexto: {
      actorEsLaPersona: cuenta !== null && cuenta.id === actorCuentaId,
      rolesActuales: (cuenta?.cuenta_rol ?? []).map((v) => v.rol.nombre).filter(esRolConocido),
      tienePerfilDocente: docenteVigenteId(persona) !== null,
      tienePerfilApoderado: persona.apoderado.length > 0,
      tienePerfilEstudiante: persona.estudiante.length > 0,
      ...conteos,
    },
  };
}

/**
 * @description Adaptador Prisma de los roles de una cuenta. Lee con una consulta de la persona y un conteo
 * agrupado por cada dato del contexto, y escribe en una transacción que serializa los cambios de roles para que dos
 * administradores no puedan dejar el sistema sin administrador activo.
 */
@Injectable()
export class RepositorioRolesPrisma
  implements RepositorioRoles, RepositorioPersonas, RepositorioAdministrativos
{
  constructor(private readonly prisma: PrismaService) {}

  async contextoDePersona(
    personaId: string,
    actorCuentaId: string,
  ): Promise<EstadoPersonaRoles | null> {
    const persona = await this.prisma.persona.findFirst({
      where: { id: personaId, fecha_eliminacion: null },
      select: SELECCION_PERSONA,
    });
    if (persona === null) {
      return null;
    }

    return aEstado(persona, actorCuentaId, await this.leerConteos(persona));
  }

  /**
   * Un conteo agrupado por dato, todos en paralelo y sin consultas en bucle. Tutoría y clases solo se
   * consultan si el docente está vigente, y los estudiantes solo si hay un apoderado vigente.
   */
  private async leerConteos(persona: PersonaLeida): Promise<ConteosDeContexto> {
    const excluir = persona.cuenta_usuario?.id ?? null;
    const docenteId = docenteVigenteId(persona);
    const [administradores, directores, esTutor, clases, estudiantes] = await Promise.all([
      contarActivas(this.prisma, Rol.ADMINISTRADOR, excluir),
      contarActivas(this.prisma, Rol.DIRECTOR, excluir),
      docenteId === null ? false : esTutorVigente(this.prisma, docenteId),
      docenteId === null ? 0 : contarClasesVigentes(this.prisma, docenteId),
      persona.apoderado.length === 0
        ? 0
        : contarEstudiantesSoloConApoderado(this.prisma, persona.id),
    ]);
    return {
      administradoresActivosOtros: administradores,
      directoresActivosOtros: directores,
      esTutorVigente: esTutor,
      estudiantesSoloConEsteApoderado: estudiantes,
      clasesAsignadasVigentes: clases,
    };
  }

  /** Una sola consulta: las cuentas con el rol buscado y todos sus roles, ordenadas por apellidos y nombres. */
  async listarAdministrativos(filtro: FiltroAdministrativos): Promise<FilaAdministrativo[]> {
    const cuentas = await this.prisma.cuenta_usuario.findMany({
      where: {
        persona: { fecha_eliminacion: null },
        cuenta_rol: {
          some: { rol: { nombre: filtro.rol ?? { in: [Rol.DIRECTOR, Rol.ADMINISTRADOR] } } },
        },
        ...condicionDeBusqueda(filtro.busqueda),
      },
      select: SELECCION_ADMINISTRATIVO,
      orderBy: [
        { persona: { apellido_paterno: 'asc' } },
        { persona: { apellido_materno: 'asc' } },
        { persona: { nombres: 'asc' } },
      ],
    });
    return cuentas.map(aFilaAdministrativo);
  }

  async estadoParaEdicion(personaId: string): Promise<EstadoParaEdicion | null> {
    const persona = await this.prisma.persona.findFirst({
      where: { id: personaId, fecha_eliminacion: null },
      select: SELECCION_PERFILES_VIGENTES,
    });
    if (persona === null) {
      return null;
    }
    return {
      tienePerfilVigente:
        persona.docente?.fecha_eliminacion === null ||
        persona.apoderado.length > 0 ||
        persona.estudiante.length > 0,
    };
  }

  /**
   * Escribe los datos personales por id. La baja de una persona es lógica (la fila sigue), así que una
   * baja posterior a la comprobación no impide la escritura; solo si la fila ya no existe Prisma lanza
   * P2025 y se responde 404.
   */
  async correoEnUsoPorOtro(correo: string, personaId: string): Promise<boolean> {
    const [cuenta, persona] = await Promise.all([
      this.prisma.cuenta_usuario.findFirst({
        where: { correo_acceso: correo, persona_id: { not: personaId } },
        select: { id: true },
      }),
      this.prisma.persona.findFirst({
        where: { correo, id: { not: personaId }, fecha_eliminacion: null },
        select: { id: true },
      }),
    ]);
    return cuenta !== null || persona !== null;
  }

  async actualizarDatosPersona(
    personaId: string,
    cambios: CambiosDatosPersona,
  ): Promise<DatosFichaPersona> {
    try {
      return aDatosFicha(
        cambios.correoAcceso === undefined
          ? await this.escribirPersona(this.prisma, personaId, cambios)
          : await this.prisma.$transaction((tx) => this.escribirConCorreo(tx, personaId, cambios)),
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException(MENSAJE_PERSONA_NO_EXISTE);
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ese correo ya pertenece a otra persona o cuenta');
      }
      throw error;
    }
  }

  /** Escribe los datos enviados de la persona y devuelve su fila de ficha. */
  private escribirPersona(
    cliente: Pick<Prisma.TransactionClient, 'persona'>,
    personaId: string,
    cambios: CambiosDatosPersona,
  ): Promise<FilaFicha> {
    return cliente.persona.update({
      where: { id: personaId },
      data: {
        nombres: cambios.nombres,
        dni: cambios.dni,
        correo: cambios.correoAcceso,
        apellido_paterno: cambios.apellidoPaterno,
        apellido_materno: cambios.apellidoMaterno,
        fecha_nacimiento: cambios.fechaNacimiento,
        genero: cambios.genero,
        telefono: cambios.telefono,
        direccion: cambios.direccion,
        fecha_modificacion: new Date(),
      },
      select: SELECCION_FICHA,
    });
  }

  /** El correo de acceso de la cuenta y el correo de contacto de la persona cambian juntos, o ninguno. */
  private async escribirConCorreo(
    tx: Prisma.TransactionClient,
    personaId: string,
    cambios: CambiosDatosPersona,
  ): Promise<FilaFicha> {
    await tx.cuenta_usuario.updateMany({
      where: { persona_id: personaId },
      data: { correo_acceso: cambios.correoAcceso, fecha_modificacion: new Date() },
    });
    return this.escribirPersona(tx, personaId, cambios);
  }

  /**
   * Escribe el cambio en una transacción. El bloqueo consultivo de la primera sentencia hace que los
   * cambios de roles se apliquen de a uno: sin él, dos transacciones que se quitan el rol de
   * Administrador una a otra no verían el borrado ajeno y ambas confirmarían. El nivel READ COMMITTED
   * se fija de forma explícita porque cada sentencia debe tomar su instantánea después de esperar el
   * bloqueo (con REPEATABLE READ se tomaría en la primera sentencia y el recuento no vería a la otra).
   * Con el bloqueo tomado vuelve a comprobar los bloqueos de las bajas, escribe los roles, crea o
   * reactiva y da de baja los perfiles y, si se retiró Administrador, cuenta los que quedan.
   */
  async aplicarRoles(cuentaId: string, personaId: string, cambio: CambioDeRoles): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const ahora = new Date();
        await tomarCandadoDeRoles(tx);
        await exigirBajasSinBloqueo(tx, personaId, cambio.perfilesADarDeBaja);
        await this.escribir(tx, cuentaId, cambio.agregar, cambio.quitar);
        await activarPerfiles(tx, personaId, cambio, ahora);
        await darDeBajaPerfiles(tx, personaId, cambio.perfilesADarDeBaja, ahora);
        if (
          cambio.quitar.includes(Rol.ADMINISTRADOR) &&
          (await contarActivas(tx, Rol.ADMINISTRADOR, null)) === 0
        ) {
          throw new UnprocessableEntityException({
            message: MENSAJE_CAMBIO_ROLES_RECHAZADO,
            codigo: CODIGO_CAMBIO_ROLES_RECHAZADO,
            detalle: [{ rol: Rol.ADMINISTRADOR, motivo: MotivoRechazo.ULTIMO_ADMINISTRADOR }],
          });
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  validarCursos(cursosIds: readonly string[]): Promise<void> {
    return validarCursos(this.prisma, cursosIds);
  }

  async existePersonaConDni(dni: string, excluirPersonaId?: string): Promise<boolean> {
    const persona = await this.prisma.persona.findFirst({
      where: {
        dni,
        fecha_eliminacion: null,
        ...(excluirPersonaId === undefined ? {} : { id: { not: excluirPersonaId } }),
      },
      select: { id: true },
    });
    return persona !== null;
  }

  async correoDeAccesoEnUso(correo: string): Promise<boolean> {
    const [cuenta, persona] = await Promise.all([
      this.prisma.cuenta_usuario.findUnique({
        where: { correo_acceso: correo },
        select: { id: true },
      }),
      this.prisma.persona.findFirst({
        where: { correo, fecha_eliminacion: null },
        select: { id: true },
      }),
    ]);
    return cuenta !== null || persona !== null;
  }

  crearPersona(datos: DatosPersonaNueva): Promise<{ id: string }> {
    return this.prisma.persona.create({
      data: {
        nombres: datos.nombres.trim(),
        apellido_paterno: datos.apellidoPaterno.trim(),
        apellido_materno: datos.apellidoMaterno?.trim() ?? null,
        dni: datos.dni.trim(),
        fecha_nacimiento: datos.fechaNacimiento,
        genero: datos.genero.trim(),
        direccion: datos.direccion?.trim() ?? null,
        telefono: datos.telefono?.trim() ?? null,
        correo: datos.correo,
      },
      select: { id: true },
    });
  }

  /** Borrado definitivo: solo sirve para deshacer una persona recién creada que no llegó a tener cuenta. */
  async eliminarPersona(personaId: string): Promise<void> {
    await this.prisma.persona.delete({ where: { id: personaId } });
  }

  /** Crea los vínculos que faltan y borra los retirados. */
  private async escribir(
    tx: Prisma.TransactionClient,
    cuentaId: string,
    agregar: readonly RolTipo[],
    quitar: readonly RolTipo[],
  ): Promise<void> {
    const ids = await this.idsDeRoles(tx, [...agregar, ...quitar]);
    if (agregar.length > 0) {
      await tx.cuenta_rol.createMany({
        data: agregar.map((rol) => ({ cuenta_usuario_id: cuentaId, rol_id: ids.get(rol)! })),
        skipDuplicates: true,
      });
    }
    if (quitar.length > 0) {
      await tx.cuenta_rol.deleteMany({
        where: { cuenta_usuario_id: cuentaId, rol_id: { in: quitar.map((rol) => ids.get(rol)!) } },
      });
    }
  }

  /** Id de cada rol por nombre; un rol que no está en la tabla es un defecto de datos del sistema. */
  private async idsDeRoles(
    tx: Prisma.TransactionClient,
    nombres: readonly RolTipo[],
  ): Promise<Map<RolTipo, string>> {
    const filas = await tx.rol.findMany({
      where: { nombre: { in: [...nombres] } },
      select: { id: true, nombre: true },
    });
    const ids = new Map(filas.map((fila) => [fila.nombre as RolTipo, fila.id]));
    for (const nombre of nombres) {
      if (!ids.has(nombre)) {
        throw new InternalServerErrorException(`El rol «${nombre}» no existe en la base de datos`);
      }
    }
    return ids;
  }
}
