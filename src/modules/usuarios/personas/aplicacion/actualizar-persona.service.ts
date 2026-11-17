import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  RepositorioPersonas,
  type CambiosDatosPersona,
  type DatosFichaPersona,
} from '../dominio/puertos/repositorio-personas.js';
import { MENSAJE_PERSONA_NO_EXISTE } from '../dominio/tipos/roles.types.js';

const MENSAJE_SIN_CAMBIOS = 'Debe indicar al menos un dato para actualizar';
const MENSAJE_DNI_EN_USO = 'Ya existe otra persona registrada con ese DNI';
const MENSAJE_CORREO_EN_USO = 'Ese correo ya pertenece a otra persona o cuenta';
const MENSAJE_PERSONA_CON_PERFIL =
  'Esta persona tiene perfil de docente, estudiante o apoderado: edítela desde su pestaña.';

/** Deja solo los campos enviados; un campo ausente (undefined) no se toca, uno en null se borra. */
function soloEnviados(cambios: CambiosDatosPersona): CambiosDatosPersona {
  return Object.fromEntries(
    Object.entries(cambios).filter(([, valor]) => valor !== undefined),
  ) as CambiosDatosPersona;
}

/**
 * @description Edición de los datos personales de una persona sin perfil de docente, estudiante ni
 * apoderado (la que se registró solo con Director o Administrador). El DNI se puede corregir mientras
 * ninguna otra persona vigente lo tenga, y el correo de acceso mientras ninguna otra persona o cuenta lo
 * use (cambia el usuario de inicio de sesión y el correo de contacto a la vez). Las personas con perfil
 * se editan desde la pantalla de su perfil.
 */
@Injectable()
export class ActualizarPersonaService {
  constructor(private readonly repositorio: RepositorioPersonas) {}

  /**
   * Rechaza con 400 un cuerpo sin datos, con 404 una persona inexistente o eliminada y con 409 una
   * persona con algún perfil vigente (uno dado de baja no cuenta), un DNI que ya tiene otra persona o un
   * correo que ya es de otra persona o cuenta. Devuelve la ficha ya actualizada. La
   * lectura del estado y la escritura no van en una transacción: si justo entre ambas se crea un perfil, la
   * edición se aplica igual (daño bajo, solo datos personales); si la persona se elimina, el adaptador
   * responde 404.
   */
  async actualizar(personaId: string, cambios: CambiosDatosPersona): Promise<DatosFichaPersona> {
    const enviados = soloEnviados(cambios);
    if (Object.keys(enviados).length === 0) {
      throw new BadRequestException(MENSAJE_SIN_CAMBIOS);
    }
    const estado = await this.repositorio.estadoParaEdicion(personaId);
    if (estado === null) {
      throw new NotFoundException(MENSAJE_PERSONA_NO_EXISTE);
    }
    if (estado.tienePerfilVigente) {
      throw new ConflictException(MENSAJE_PERSONA_CON_PERFIL);
    }
    if (
      enviados.dni !== undefined &&
      (await this.repositorio.existePersonaConDni(enviados.dni, personaId))
    ) {
      throw new ConflictException(MENSAJE_DNI_EN_USO);
    }
    if (enviados.correoAcceso !== undefined) {
      enviados.correoAcceso = enviados.correoAcceso.trim().toLowerCase();
      if (await this.repositorio.correoEnUsoPorOtro(enviados.correoAcceso, personaId)) {
        throw new ConflictException(MENSAJE_CORREO_EN_USO);
      }
    }
    return this.repositorio.actualizarDatosPersona(personaId, enviados);
  }
}
