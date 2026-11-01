import { Injectable } from '@nestjs/common';
import { fechaEnLima } from '../../../../common/fechas/fecha-en-lima.js';
import { esFechaReal } from '../../../../common/fechas/fecha-real.js';
import { traducirErrorAsistencia } from '../../compartido/aplicacion/traducir-error-asistencia.js';
import { ErrorAsistencia } from '../../compartido/dominio/errores/error-asistencia.js';
import { DiaAsistencia } from '../dominio/modelo/dia-asistencia.entity.js';
import type { DiaDeAsistencia } from '../dominio/tipos/asistencia.types.js';
import { ContextoAsistenciaService } from './contexto-asistencia.service.js';

/**
 * @description Consulta de la asistencia diaria de la sección que tutorea una cuenta, de cualquier día.
 * Los días pasados son de solo lectura y los fines de semana no hay clases.
 */
@Injectable()
export class ConsultaAsistenciaService {
  constructor(private readonly contexto: ContextoAsistenciaService) {}

  /**
   * Devuelve la asistencia de la sección en una fecha. Las fechas fuera del año escolar, los fines
   * de semana y los días futuros no tienen registros posibles, así que se responden sin consultar
   * alumnos ni registros.
   *
   * @param fecha `AAAA-MM-DD`; si se omite, hoy en Lima.
   * @throws BadRequestException `FECHA_INVALIDA` si la fecha no existe en el calendario.
   * @throws ForbiddenException `SIN_SECCION_TUTOR` si la cuenta no tutorea una sección.
   */
  async consultar(cuentaId: string, fecha?: string): Promise<DiaDeAsistencia> {
    try {
      const hoy = fechaEnLima(new Date());
      const dia = fecha ?? hoy;
      if (!esFechaReal(dia)) {
        throw ErrorAsistencia.fechaInvalida();
      }
      const seccion = await this.contexto.exigirSeccion(cuentaId);
      const diaAsistencia = DiaAsistencia.abrir(seccion, dia, hoy);
      if (diaAsistencia.tieneDatos) {
        const { alumnos, registros } = await this.contexto.leerDia(seccion.id, dia);
        diaAsistencia.cargar(alumnos, registros);
      }
      return diaAsistencia.aVista();
    } catch (error) {
      throw traducirErrorAsistencia(error);
    }
  }
}
