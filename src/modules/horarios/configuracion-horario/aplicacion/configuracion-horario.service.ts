import { Injectable } from '@nestjs/common';
import { generarFranjas } from '../dominio/reglas/generador-franjas.js';
import type { ParametrosHorario } from '../dominio/tipos/configuracion-horario.types.js';
import { ErrorConfiguracion } from '../dominio/errores/error-configuracion.js';
import { fechaEnLima } from '../../../../common/fechas/fecha-en-lima.js';
import type {
  JornadaConfigurada,
  JornadaGuardada,
} from '../dominio/tipos/jornada-configurada.types.js';
import {
  exigirJornadaEditable,
  motivoBloqueoJornada,
} from '../dominio/reglas/regla-edicion-jornada.js';
import { RepositorioConfiguracionHorario } from '../dominio/puertos/repositorio-configuracion-horario.js';
import { traducirErrorConfiguracion } from './traducir-error-configuracion.js';

/**
 * @description Casos de uso de la jornada escolar de un año: consultarla y definirla. Calcula las
 * franjas a partir de los parámetros y aplica la regla de que la jornada solo se modifica antes de
 * que inicien las clases y mientras el año no esté cerrado.
 */
@Injectable()
export class ConfiguracionHorarioService {
  constructor(private readonly repositorio: RepositorioConfiguracionHorario) {}

  /**
   * Devuelve la jornada del año con sus franjas y si todavía se puede modificar.
   *
   * @throws NotFoundException con el código `JORNADA_NO_CONFIGURADA` si el año aún no tiene jornada.
   */
  async consultar(anioEscolarId: string): Promise<JornadaConfigurada> {
    const jornada = await this.repositorio.obtener(anioEscolarId);
    if (!jornada) {
      throw traducirErrorConfiguracion(ErrorConfiguracion.jornadaNoConfigurada());
    }
    return this.aJornadaConfigurada(anioEscolarId, jornada, fechaEnLima(new Date()));
  }

  /**
   * Crea o actualiza la jornada del año y regenera sus franjas.
   *
   * @param parametros Hora de inicio, duración de la hora pedagógica, cantidad de horas y recesos.
   * @throws BadRequestException si los parámetros no forman una jornada válida.
   * @throws NotFoundException si el año no existe.
   * @throws ConflictException si el año está cerrado, las clases ya iniciaron o se quita una hora
   * que algún horario usa.
   */
  async guardar(anioEscolarId: string, parametros: ParametrosHorario): Promise<JornadaConfigurada> {
    const hoy = fechaEnLima(new Date());

    try {
      const franjas = generarFranjas(parametros);
      const jornada = await this.repositorio.guardar(anioEscolarId, parametros, franjas, (anio) =>
        exigirJornadaEditable(anio, hoy),
      );
      return this.aJornadaConfigurada(anioEscolarId, jornada, hoy);
    } catch (error) {
      throw traducirErrorConfiguracion(error);
    }
  }

  private aJornadaConfigurada(
    anioEscolarId: string,
    jornada: JornadaGuardada,
    hoy: string,
  ): JornadaConfigurada {
    const motivoBloqueo = motivoBloqueoJornada(
      { estado: jornada.estadoAnio, fechaInicio: jornada.fechaInicioClases },
      hoy,
    );

    return {
      anioEscolarId,
      anio: jornada.anio,
      horaInicio: jornada.horaInicio,
      duracionHoraMin: jornada.duracionHoraMin,
      cantidadHoras: jornada.cantidadHoras,
      recesos: jornada.recesos,
      franjas: jornada.franjas,
      horaFin: jornada.franjas.at(-1)?.horaFin ?? jornada.horaInicio,
      editable: motivoBloqueo === null,
      motivoBloqueo,
      fechaInicioClases: jornada.fechaInicioClases,
      horariosArmados: jornada.horariosArmados,
    };
  }
}
