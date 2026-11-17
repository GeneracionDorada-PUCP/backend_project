import { ConflictException, Logger } from '@nestjs/common';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { AutenticacionService } from '../../../autenticacion/aplicacion/autenticacion.service.js';
import type { RepositorioVinculos } from '../dominio/puertos/repositorio-vinculos.js';
import type {
  ApoderadoCreado,
  VinculoConApoderado,
  VinculoConEstudiante,
} from '../dominio/tipos/vinculos.types.js';

/** Correo sin espacios ni mayúsculas, como lo guarda y lo compara el sistema. */
export function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/** El correo de acceso de un apoderado nuevo se guarda normalizado; un apoderado existente queda igual. */
export function conCorreoDeAccesoNormalizado(vinculo: VinculoConApoderado): VinculoConApoderado {
  return vinculo.nuevo
    ? {
        ...vinculo,
        nuevo: { ...vinculo.nuevo, correoAcceso: normalizarCorreo(vinculo.nuevo.correoAcceso) },
      }
    : vinculo;
}

/** El correo de contacto de un estudiante nuevo, si lo trae, se guarda normalizado. */
export function conCorreoDeContactoNormalizado(
  vinculo: VinculoConEstudiante,
): VinculoConEstudiante {
  const { nuevo } = vinculo;
  return nuevo?.correo
    ? { ...vinculo, nuevo: { ...nuevo, correo: normalizarCorreo(nuevo.correo) } }
    : vinculo;
}

/**
 * Comprueba que los DNI y los correos de las personas nuevas no pertenezcan a otra persona o cuenta:
 * un correo es de una sola persona. Lanza 409 con el primero que choca; no escribe nada.
 */
export async function exigirPersonasNuevasLibres(
  repositorio: RepositorioVinculos,
  dnis: readonly string[],
  correos: readonly string[],
): Promise<void> {
  const dniEnUso = dnis.length > 0 ? await repositorio.dnisEnUso(dnis) : [];
  if (dniEnUso.length > 0) {
    throw new ConflictException(`Ya existe una persona registrada con el DNI ${dniEnUso[0]}`);
  }
  const correosEnUso = correos.length > 0 ? await repositorio.correosEnUso(correos) : [];
  if (correosEnUso.length > 0) {
    throw new ConflictException(`El correo ${correosEnUso[0]} ya está registrado en el sistema`);
  }
}

/**
 * Genera la cuenta (contraseña temporal por correo) de cada apoderado nuevo, después de confirmada la
 * escritura porque Autenticación no participa de ella. Devuelve los correos de las cuentas que fallaron;
 * lo ya escrito no se deshace.
 */
export async function generarCuentasDeApoderados(
  autenticacion: AutenticacionService,
  logger: Logger,
  nuevos: readonly ApoderadoCreado[],
): Promise<string[]> {
  const pendientes: string[] = [];
  for (const nuevo of nuevos) {
    try {
      await autenticacion.generarCredencialesPersona({
        personaId: nuevo.personaId,
        correoAcceso: nuevo.correoAcceso,
        rolNombre: Rol.APODERADO,
        nombresPersona: nuevo.nombres,
      });
    } catch (error) {
      logger.error(`No se pudo generar la cuenta de ${nuevo.correoAcceso}`, error);
      pendientes.push(nuevo.correoAcceso);
    }
  }
  return pendientes;
}
