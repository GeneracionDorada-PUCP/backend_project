import { Injectable } from '@nestjs/common';
import { fechaEnLima } from '../../../../common/fechas/fecha-en-lima.js';
import { traducirErrorAsistencia } from '../../compartido/aplicacion/traducir-error-asistencia.js';
import { DiaAsistencia } from '../dominio/modelo/dia-asistencia.entity.js';
import { RepositorioAsistencia } from '../dominio/puertos/repositorio-asistencia.js';
import type {
  CambioEntrada,
  DiaDeAsistencia,
  RegistroEntrada,
} from '../dominio/tipos/asistencia.types.js';
import { ContextoAsistenciaService } from './contexto-asistencia.service.js';

/**
 * @description Escritura de la asistencia diaria de la sección que tutorea una cuenta: registrar el día
 * de hoy completo y corregir lo registrado hoy. Las reglas del día viven en `DiaAsistencia`; el servicio
 * busca la sección, lee, se las pide a la entidad y entrega al repositorio lo que hay que escribir.
 */
@Injectable()
export class RegistroAsistenciaService {
  constructor(
    private readonly contexto: ContextoAsistenciaService,
    private readonly repositorio: RepositorioAsistencia,
  ) {}

  /**
   * Guarda la asistencia de hoy de todos los alumnos confirmados. Solo se puede hacer una vez al día;
   * después se corrige con `corregirHoy`.
   *
   * @throws ForbiddenException `SIN_SECCION_TUTOR` si la cuenta no tutorea una sección.
   * @throws BadRequestException `FUERA_DEL_ANIO` si hoy no está dentro del año escolar,
   * `SIN_CLASES_HOY` en fin de semana, `SECCION_SIN_ALUMNOS` si no hay alumnos confirmados o
   * `ALUMNOS_INCOMPLETOS` si la lista no los incluye a todos una sola vez.
   * @throws ConflictException `REGISTRO_YA_EXISTE` si hoy ya se registró, incluso por una petición
   * simultánea.
   */
  async registrarHoy(
    cuentaId: string,
    registros: readonly RegistroEntrada[],
  ): Promise<DiaDeAsistencia> {
    try {
      const dia = await this.abrirHoy(cuentaId);
      await this.cargarDia(dia);
      const aEscribir = dia.registrar(registros);
      await this.repositorio.crearRegistros(dia.fecha, aEscribir);
      return dia.aVista();
    } catch (error) {
      throw traducirErrorAsistencia(error);
    }
  }

  /**
   * Corrige la asistencia de hoy: cambia estado u observación de los alumnos indicados y agrega a
   * quienes se confirmaron después de guardar. Solo se escriben las filas que cambian.
   *
   * @throws ForbiddenException `SIN_SECCION_TUTOR` si la cuenta no tutorea una sección.
   * @throws BadRequestException `FUERA_DEL_ANIO` si hoy no está dentro del año escolar,
   * `SIN_CLASES_HOY` en fin de semana, `ALUMNOS_INCOMPLETOS` si una matrícula se repite,
   * `MATRICULA_AJENA` si no es de la sección o `ESTADO_OBLIGATORIO` si falta el estado de un
   * alumno nuevo.
   * @throws ConflictException `REGISTRO_NO_EXISTE` si hoy todavía no se registró la asistencia.
   */
  async corregirHoy(cuentaId: string, cambios: readonly CambioEntrada[]): Promise<DiaDeAsistencia> {
    try {
      const dia = await this.abrirHoy(cuentaId);
      DiaAsistencia.exigirSinRepetidos(cambios);
      await this.cargarDia(dia);
      const plan = dia.corregir(cambios);
      if (plan.crear.length > 0 || plan.actualizar.length > 0) {
        await this.repositorio.corregirRegistros(dia.fecha, plan);
      }
      return dia.aVista();
    } catch (error) {
      throw traducirErrorAsistencia(error);
    }
  }

  /**
   * Abre el día de hoy para escribir: las escrituras son siempre sobre hoy en Lima, dentro del año
   * escolar y en días con clases. Falla antes de leer alumnos y registros.
   */
  private async abrirHoy(cuentaId: string): Promise<DiaAsistencia> {
    const hoy = fechaEnLima(new Date());
    const seccion = await this.contexto.exigirSeccion(cuentaId);
    const dia = DiaAsistencia.abrir(seccion, hoy, hoy);
    dia.exigirEscritura();
    return dia;
  }

  /** Lee los alumnos y los registros del día y se los entrega a la entidad. */
  private async cargarDia(dia: DiaAsistencia): Promise<void> {
    const { alumnos, registros } = await this.contexto.leerDia(dia.seccion.id, dia.fecha);
    dia.cargar(alumnos, registros);
  }
}
