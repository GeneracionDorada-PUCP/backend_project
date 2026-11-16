import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { AutenticacionService } from '../../../autenticacion/aplicacion/autenticacion.service.js';
import { RepositorioVinculos } from '../dominio/puertos/repositorio-vinculos.js';
import { problemaEnVinculosConApoderados } from '../dominio/reglas/validar-vinculos.js';
import type { EstudianteNuevo, VinculoConApoderado } from '../dominio/tipos/vinculos.types.js';

const MENSAJE_APODERADO_NO_EXISTE =
  'Uno de los apoderados seleccionados no existe o está dado de baja';
const MENSAJE_CORREO_REPETIDO = 'Dos personas nuevas no pueden tener el mismo correo';

/** Datos del estudiante nuevo y de sus apoderados, existentes o nuevos. */
export interface DatosEstudianteARegistrar {
  estudiante: EstudianteNuevo;
  apoderados: VinculoConApoderado[];
}

/** Lo creado y los correos de los apoderados nuevos cuya cuenta no se pudo generar. */
export interface EstudianteRegistrado {
  estudianteId: string;
  personaId: string;
  apoderadosNuevos: { apoderadoId: string; correoAcceso: string }[];
  cuentasPendientes: string[];
}

/** Correo de acceso sin espacios ni mayúsculas, como lo guarda y lo compara el sistema. */
function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/**
 * @description Alta de un estudiante con sus apoderados desde «Registrar persona». El estudiante no tiene
 * cuenta de acceso ni matrícula. Todo se comprueba antes de escribir (apoderado obligatorio, un solo
 * principal, DNI y correos libres); luego el adaptador crea estudiante, apoderados nuevos y vínculos en una
 * sola transacción. Las cuentas de los apoderados nuevos se generan después de confirmarla porque
 * Autenticación no participa de ella: si una falla, el alta se conserva y su correo se informa en
 * `cuentasPendientes`.
 */
@Injectable()
export class RegistrarEstudianteService {
  private readonly logger = new Logger(RegistrarEstudianteService.name);

  constructor(
    private readonly repositorio: RepositorioVinculos,
    private readonly autenticacion: AutenticacionService,
  ) {}

  /**
   * @throws BadRequestException si los apoderados incumplen las reglas (ninguno, principal, repetidos)
   * @throws UnprocessableEntityException si un apoderado existente no existe o está dado de baja
   * @throws ConflictException si un DNI o un correo de acceso ya están en uso
   */
  async registrar(datos: DatosEstudianteARegistrar): Promise<EstudianteRegistrado> {
    const apoderados = datos.apoderados.map((vinculo) => this.normalizar(vinculo));
    const estudiante = this.normalizarEstudiante(datos.estudiante);
    const problema = problemaEnVinculosConApoderados(apoderados);
    if (problema) {
      throw new BadRequestException(problema);
    }
    await this.exigirDatosValidos(estudiante, apoderados);

    const creado = await this.repositorio.crearEstudianteConApoderados({ estudiante, apoderados });
    const cuentasPendientes = await this.generarCuentas(creado.apoderadosNuevos);

    return {
      estudianteId: creado.estudianteId,
      personaId: creado.personaId,
      apoderadosNuevos: creado.apoderadosNuevos.map(({ apoderadoId, correoAcceso }) => ({
        apoderadoId,
        correoAcceso,
      })),
      cuentasPendientes,
    };
  }

  private normalizar(vinculo: VinculoConApoderado): VinculoConApoderado {
    return vinculo.nuevo
      ? {
          ...vinculo,
          nuevo: { ...vinculo.nuevo, correoAcceso: normalizarCorreo(vinculo.nuevo.correoAcceso) },
        }
      : vinculo;
  }

  /** El correo de contacto del estudiante se guarda sin espacios ni mayúsculas, como el de las demás personas. */
  private normalizarEstudiante(estudiante: EstudianteNuevo): EstudianteNuevo {
    return estudiante.correo
      ? { ...estudiante, correo: normalizarCorreo(estudiante.correo) }
      : estudiante;
  }

  /** Apoderados existentes vigentes, DNI libres y correos libres (de acceso o de contacto); no escribe nada. */
  private async exigirDatosValidos(
    estudiante: EstudianteNuevo,
    apoderados: readonly VinculoConApoderado[],
  ): Promise<void> {
    const existentes = apoderados.flatMap((v) => (v.apoderadoId ? [v.apoderadoId] : []));
    if (!(await this.repositorio.apoderadosVigentesExisten(existentes))) {
      throw new UnprocessableEntityException(MENSAJE_APODERADO_NO_EXISTE);
    }
    const nuevos = apoderados.flatMap((v) => (v.nuevo ? [v.nuevo] : []));
    const dniEnUso = await this.repositorio.dnisEnUso([
      estudiante.dni,
      ...nuevos.map((n) => n.dni),
    ]);
    if (dniEnUso.length > 0) {
      throw new ConflictException(`Ya existe una persona registrada con el DNI ${dniEnUso[0]}`);
    }
    const correos = [
      ...nuevos.map((n) => n.correoAcceso),
      ...(estudiante.correo ? [estudiante.correo] : []),
    ];
    if (new Set(correos).size !== correos.length) {
      throw new BadRequestException(MENSAJE_CORREO_REPETIDO);
    }
    const correosEnUso = correos.length > 0 ? await this.repositorio.correosEnUso(correos) : [];
    if (correosEnUso.length > 0) {
      throw new ConflictException(`El correo ${correosEnUso[0]} ya está registrado en el sistema`);
    }
  }

  /** Genera la cuenta de cada apoderado nuevo; devuelve los correos de las que fallaron. */
  private async generarCuentas(
    nuevos: readonly { personaId: string; correoAcceso: string; nombres: string }[],
  ): Promise<string[]> {
    const pendientes: string[] = [];
    for (const nuevo of nuevos) {
      try {
        await this.autenticacion.generarCredencialesPersona({
          personaId: nuevo.personaId,
          correoAcceso: nuevo.correoAcceso,
          rolNombre: Rol.APODERADO,
          nombresPersona: nuevo.nombres,
        });
      } catch (error) {
        this.logger.error(`No se pudo generar la cuenta de ${nuevo.correoAcceso}`, error);
        pendientes.push(nuevo.correoAcceso);
      }
    }
    return pendientes;
  }
}
