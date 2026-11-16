import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { AutenticacionService } from '../../../autenticacion/aplicacion/autenticacion.service.js';
import { RepositorioRoles } from '../dominio/puertos/repositorio-roles.js';
import { advertenciasDeDirector } from '../dominio/reglas/validar-cambio-de-roles.js';
import type { CodigoAdvertencia, PerfilGestionado } from '../dominio/tipos/roles.types.js';

const MENSAJE_DNI_REPETIDO =
  'Ya existe una persona registrada con ese DNI. Gestione sus roles desde su ficha.';
const MENSAJE_CORREO_EN_USO = 'El correo de acceso ya está registrado en el sistema';
const MENSAJE_CURSOS_SIN_DOCENTE = 'Solo se pueden indicar cursos si uno de los roles es Docente';

/** Roles con los que se puede dar de alta una persona; Tutor y Estudiante se asignan por otras vías. */
export type RolRegistrable =
  typeof Rol.DIRECTOR | typeof Rol.ADMINISTRADOR | typeof Rol.DOCENTE | typeof Rol.APODERADO;

/** Datos de la persona nueva; `roles` trae de uno a cuatro roles sin repetidos y `cursosIds` solo aplica a Docente. */
export interface DatosPersonaARegistrar {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  dni: string;
  fechaNacimiento: Date;
  genero: string;
  telefono?: string;
  direccion?: string;
  correoAcceso: string;
  roles: RolRegistrable[];
  cursosIds?: string[];
}

/** Ids de lo creado, los avisos sobre el cargo de Director y los perfiles que se crearon con los roles. */
export interface PersonaRegistrada {
  personaId: string;
  cuentaId: string;
  correoAcceso: string;
  advertencias: CodigoAdvertencia[];
  perfilesActivados: PerfilGestionado[];
}

/** Perfiles que acompañan a cada rol pedido, en el orden de los roles; Director y Administrador no tienen. */
function perfilesDe(roles: readonly RolRegistrable[]): PerfilGestionado[] {
  return roles.filter(
    (rol): rol is PerfilGestionado => rol === Rol.DOCENTE || rol === Rol.APODERADO,
  );
}

/**
 * @description Alta unificada de una persona nueva con su cuenta, sus roles y sus perfiles. Crea la persona,
 * genera sus credenciales con el primer rol pedido (la contraseña temporal y el correo de bienvenida los
 * resuelve Autenticación) y delega en la operación de roles el resto: los roles restantes y los perfiles
 * de docente y apoderado de todos los roles pedidos. Como la cuenta nace con el primer rol por las
 * credenciales, ese rol no se vuelve a agregar, pero su perfil (si es Docente o Apoderado) sí se crea en
 * la segunda operación; así la cuenta termina con exactamente los roles pedidos y el perfil de cada uno.
 */
@Injectable()
export class RegistrarPersonaService {
  private readonly logger = new Logger(RegistrarPersonaService.name);

  constructor(
    private readonly repositorio: RepositorioRoles,
    private readonly autenticacion: AutenticacionService,
  ) {}

  /**
   * Rechaza con 400 los cursos sin rol Docente, con 404 o 400 los cursos inexistentes o de un área no
   * vigente, y con 409 un DNI de una persona vigente o un correo ya usado, todo antes de crear nada (una
   * persona que ya existe se gestiona desde su ficha, no se vincula aquí). Si falla la generación de
   * credenciales, elimina la persona recién creada para no dejarla huérfana y relanza el error original.
   * Tras esas validaciones previas, el segundo paso (roles restantes y perfiles) solo puede fallar por
   * una carrera, como un código de docente tomado a la vez (409), o por una caída de la base de datos:
   * en ese caso la persona y su cuenta con el primer rol ya existen, el error sube sin deshacer nada y
   * el resto se completa luego desde «Gestionar roles» en la ficha de la persona.
   */
  async registrar(
    datos: DatosPersonaARegistrar,
    actorCuentaId: string,
  ): Promise<PersonaRegistrada> {
    await this.exigirCursosValidos(datos);
    const correoAcceso = datos.correoAcceso.trim().toLowerCase();
    await this.exigirDatosLibres(datos.dni, correoAcceso);

    const { id: personaId } = await this.crearPersona(datos, correoAcceso);

    const [primerRol] = datos.roles;
    const credenciales = await this.generarCredenciales(personaId, {
      correoAcceso,
      rolNombre: primerRol,
      nombresPersona: datos.nombres,
    });
    const perfiles = await this.completarRolesYPerfiles(
      credenciales.cuentaUsuarioId,
      personaId,
      datos,
    );

    return {
      personaId,
      cuentaId: credenciales.cuentaUsuarioId,
      correoAcceso: credenciales.correoAcceso,
      advertencias: await this.advertencias(personaId, actorCuentaId, datos.roles),
      perfilesActivados: perfiles,
    };
  }

  /**
   * Segundo paso: agrega los roles que la cuenta no recibió con las credenciales (todos menos el primero)
   * y crea los perfiles de todos los roles pedidos que tienen uno. Devuelve los perfiles creados.
   */
  private async completarRolesYPerfiles(
    cuentaId: string,
    personaId: string,
    datos: DatosPersonaARegistrar,
  ): Promise<PerfilGestionado[]> {
    const otrosRoles = datos.roles.slice(1);
    const perfiles = perfilesDe(datos.roles);
    if (otrosRoles.length > 0 || perfiles.length > 0) {
      await this.repositorio.aplicarRoles(cuentaId, personaId, {
        agregar: otrosRoles,
        quitar: [],
        perfilesAActivar: perfiles,
        perfilesADarDeBaja: [],
        cursosIds: datos.roles.includes(Rol.DOCENTE) ? (datos.cursosIds ?? []) : [],
      });
    }
    return perfiles;
  }

  /** Los cursos solo se admiten con el rol Docente y deben ser válidos; se comprueba antes de crear nada. */
  private async exigirCursosValidos(datos: DatosPersonaARegistrar): Promise<void> {
    const cursosIds = datos.cursosIds ?? [];
    if (cursosIds.length === 0) {
      return;
    }
    if (!datos.roles.includes(Rol.DOCENTE)) {
      throw new BadRequestException(MENSAJE_CURSOS_SIN_DOCENTE);
    }
    await this.repositorio.validarCursos(cursosIds);
  }

  /** Crea la persona con el correo de acceso como correo de contacto. */
  private crearPersona(datos: DatosPersonaARegistrar, correo: string): Promise<{ id: string }> {
    return this.repositorio.crearPersona({
      nombres: datos.nombres,
      apellidoPaterno: datos.apellidoPaterno,
      apellidoMaterno: datos.apellidoMaterno,
      dni: datos.dni,
      fechaNacimiento: datos.fechaNacimiento,
      genero: datos.genero,
      telefono: datos.telefono,
      direccion: datos.direccion,
      correo,
    });
  }

  /** El DNI no puede pertenecer a otra persona vigente ni el correo a otra cuenta. */
  private async exigirDatosLibres(dni: string, correoAcceso: string): Promise<void> {
    if (await this.repositorio.existePersonaConDni(dni)) {
      throw new ConflictException(MENSAJE_DNI_REPETIDO);
    }
    if (await this.repositorio.correoDeAccesoEnUso(correoAcceso)) {
      throw new ConflictException(MENSAJE_CORREO_EN_USO);
    }
  }

  /** Genera la cuenta; si falla, deshace la persona creada y relanza el error original. */
  private async generarCredenciales(
    personaId: string,
    datos: { correoAcceso: string; rolNombre: RolRegistrable; nombresPersona: string },
  ): Promise<{ cuentaUsuarioId: string; correoAcceso: string }> {
    try {
      return await this.autenticacion.generarCredencialesPersona({ personaId, ...datos });
    } catch (error) {
      await this.repositorio.eliminarPersona(personaId).catch((fallo: unknown) => {
        this.logger.error(
          `No se pudo eliminar a la persona ${personaId} tras el fallo del alta`,
          fallo,
        );
      });
      throw error;
    }
  }

  /** Avisos sobre Director según los otros directores activos; la cuenta nueva ya no cuenta entre ellos. */
  private async advertencias(
    personaId: string,
    actorCuentaId: string,
    roles: readonly string[],
  ): Promise<CodigoAdvertencia[]> {
    const estado = await this.repositorio.contextoDePersona(personaId, actorCuentaId);
    return advertenciasDeDirector(
      estado?.contexto.directoresActivosOtros ?? 0,
      roles.includes(Rol.DIRECTOR),
    );
  }
}
