import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AutenticacionService } from '../../../autenticacion/aplicacion/autenticacion.service.js';
import { RepositorioVinculos } from '../dominio/puertos/repositorio-vinculos.js';
import {
  problemaAlQuitarApoderados,
  problemaEnReemplazoDeEstudiantes,
} from '../dominio/reglas/validar-reemplazo-vinculos.js';
import {
  problemaEnVinculosConApoderados,
  problemaEnVinculosConEstudiantes,
} from '../dominio/reglas/validar-vinculos.js';
import type {
  ApoderadoDelEstudiante,
  EstudianteDelApoderado,
  ResultadoReemplazoEstudiantes,
  VinculoConApoderado,
  VinculoConEstudiante,
} from '../dominio/tipos/vinculos.types.js';
import {
  conCorreoDeAccesoNormalizado,
  conCorreoDeContactoNormalizado,
  exigirPersonasNuevasLibres,
  generarCuentasDeApoderados,
} from './vinculos-comunes.js';

const MENSAJE_ESTUDIANTE_NO_EXISTE = 'El estudiante no existe o está dado de baja';
const MENSAJE_APODERADO_NO_EXISTE = 'El apoderado no existe o está dado de baja';
const MENSAJE_APODERADO_SELECCIONADO_NO_EXISTE =
  'Uno de los apoderados seleccionados no existe o está dado de baja';
const MENSAJE_ESTUDIANTE_SELECCIONADO_NO_EXISTE =
  'Uno de los estudiantes seleccionados no existe o está dado de baja';
const MENSAJE_CORREO_REPETIDO = 'Dos personas nuevas no pueden tener el mismo correo';

/** Resultado de reemplazar los apoderados de un estudiante: los creados y las cuentas que no se pudieron generar. */
export interface ApoderadosReemplazados {
  apoderadosNuevos: { apoderadoId: string; correoAcceso: string }[];
  cuentasPendientes: string[];
}

/**
 * @description Edición de los vínculos entre estudiantes y apoderados desde «Editar persona». Cada
 * operación recibe el conjunto final y comprueba las reglas contra lo guardado antes de escribir: un
 * estudiante conserva al menos un apoderado y un solo principal, un apoderado con estudiantes conserva al
 * menos uno, y no se quita a un principal sin que el estudiante tenga otro. Todo se escribe en una sola
 * transacción; las cuentas de los apoderados nuevos se generan después de confirmarla.
 */
@Injectable()
export class EditarVinculosService {
  private readonly logger = new Logger(EditarVinculosService.name);

  constructor(
    private readonly repositorio: RepositorioVinculos,
    private readonly autenticacion: AutenticacionService,
  ) {}

  /** @throws NotFoundException si el estudiante no existe o está dado de baja */
  async apoderadosDeEstudiante(estudianteId: string): Promise<ApoderadoDelEstudiante[]> {
    const lista = await this.repositorio.obtenerApoderadosDeEstudiante(estudianteId);
    if (!lista) {
      throw new NotFoundException(MENSAJE_ESTUDIANTE_NO_EXISTE);
    }
    return lista;
  }

  /** @throws NotFoundException si el apoderado no existe o está dado de baja */
  async estudiantesDeApoderado(apoderadoId: string): Promise<EstudianteDelApoderado[]> {
    const lista = await this.repositorio.obtenerEstudiantesDeApoderado(apoderadoId);
    if (!lista) {
      throw new NotFoundException(MENSAJE_APODERADO_NO_EXISTE);
    }
    return lista;
  }

  /**
   * @throws NotFoundException si el estudiante no existe
   * @throws BadRequestException si la lista incumple las reglas (ninguno, principal, repetidos)
   * @throws UnprocessableEntityException si un apoderado no existe o quitarlo lo dejaría sin estudiantes
   * @throws ConflictException si el DNI o el correo de un apoderado nuevo ya están en uso
   */
  async reemplazarApoderadosDeEstudiante(
    estudianteId: string,
    vinculos: readonly VinculoConApoderado[],
  ): Promise<ApoderadosReemplazados> {
    const actuales = await this.apoderadosDeEstudiante(estudianteId);
    const finales = vinculos.map((vinculo) => conCorreoDeAccesoNormalizado(vinculo));
    await this.exigirApoderadosValidos(actuales, finales);

    const creados = await this.repositorio.reemplazarApoderadosDeEstudiante(estudianteId, finales);
    const cuentasPendientes = await generarCuentasDeApoderados(
      this.autenticacion,
      this.logger,
      creados,
    );
    return {
      apoderadosNuevos: creados.map(({ apoderadoId, correoAcceso }) => ({
        apoderadoId,
        correoAcceso,
      })),
      cuentasPendientes,
    };
  }

  /**
   * Lista con al menos un apoderado y un solo principal, apoderados existentes y vigentes, nadie que quede sin
   * estudiantes y DNI y correos libres para los nuevos; no escribe nada.
   */
  private async exigirApoderadosValidos(
    actuales: readonly ApoderadoDelEstudiante[],
    finales: readonly VinculoConApoderado[],
  ): Promise<void> {
    const problema = problemaEnVinculosConApoderados(finales);
    if (problema) {
      throw new BadRequestException(problema);
    }
    const ids = finales.flatMap((v) => (v.apoderadoId ? [v.apoderadoId] : []));
    if (!(await this.repositorio.apoderadosVigentesExisten(ids))) {
      throw new UnprocessableEntityException(MENSAJE_APODERADO_SELECCIONADO_NO_EXISTE);
    }
    const sinEstudiantes = problemaAlQuitarApoderados(actuales, ids);
    if (sinEstudiantes) {
      throw new UnprocessableEntityException(sinEstudiantes);
    }
    const nuevos = finales.flatMap((v) => (v.nuevo ? [v.nuevo] : []));
    await exigirPersonasNuevasLibres(
      this.repositorio,
      nuevos.map((n) => n.dni),
      nuevos.map((n) => n.correoAcceso),
    );
  }

  /**
   * @throws NotFoundException si el apoderado no existe
   * @throws BadRequestException si la lista tiene estudiantes repetidos o ambiguos
   * @throws UnprocessableEntityException si incumple los mínimos o el principal, o un estudiante no existe
   * @throws ConflictException si el DNI o el correo de un estudiante nuevo ya están en uso
   */
  async reemplazarEstudiantesDeApoderado(
    apoderadoId: string,
    vinculos: readonly VinculoConEstudiante[],
  ): Promise<ResultadoReemplazoEstudiantes> {
    const actuales = await this.estudiantesDeApoderado(apoderadoId);
    const finales = vinculos.map((vinculo) => conCorreoDeContactoNormalizado(vinculo));
    const problema = problemaEnVinculosConEstudiantes(finales);
    if (problema) {
      throw new BadRequestException(problema);
    }
    const reglas = problemaEnReemplazoDeEstudiantes(actuales, finales);
    if (reglas) {
      throw new UnprocessableEntityException(reglas);
    }
    await this.exigirDatosValidos(actuales, finales);
    return this.repositorio.reemplazarEstudiantesDeApoderado(apoderadoId, finales);
  }

  /** Estudiantes nuevos con DNI y correo libres (y distintos entre sí), y los que se agregan existen y están vigentes. */
  private async exigirDatosValidos(
    actuales: readonly EstudianteDelApoderado[],
    finales: readonly VinculoConEstudiante[],
  ): Promise<void> {
    const yaVinculados = actuales.map((a) => a.estudianteId);
    const agregados = finales.flatMap((v) =>
      v.estudianteId && !yaVinculados.includes(v.estudianteId) ? [v.estudianteId] : [],
    );
    if (!(await this.repositorio.estudiantesVigentesExisten(agregados))) {
      throw new UnprocessableEntityException(MENSAJE_ESTUDIANTE_SELECCIONADO_NO_EXISTE);
    }
    const nuevos = finales.flatMap((v) => (v.nuevo ? [v.nuevo] : []));
    const correos = nuevos.flatMap((n) => (n.correo ? [n.correo] : []));
    if (new Set(correos).size !== correos.length) {
      throw new BadRequestException(MENSAJE_CORREO_REPETIDO);
    }
    await exigirPersonasNuevasLibres(
      this.repositorio,
      nuevos.map((n) => n.dni),
      correos,
    );
  }
}
