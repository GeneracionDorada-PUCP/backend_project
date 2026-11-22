import { Injectable } from '@nestjs/common';
import { fechaEnLima } from '../../../../common/fechas/fecha-en-lima.js';
import { traducirErrorAsistencia } from '../../compartido/aplicacion/traducir-error-asistencia.js';
import { ErrorAsistencia } from '../../compartido/dominio/errores/error-asistencia.js';
import { exigirSeccionDelTutor } from '../../compartido/dominio/exigir-seccion-del-tutor.js';
import { RepositorioSeccionTutor } from '../../compartido/dominio/puertos/repositorio-seccion-tutor.js';
import type { SeccionDelTutor } from '../../compartido/dominio/tipos/asistencia-comun.types.js';
import { RepositorioReporteAsistencia } from '../dominio/puertos/repositorio-reporte-asistencia.js';
import { armarDetalleDiario } from '../dominio/reglas/detalle-diario.js';
import {
  elegirPeriodoPorDefecto,
  esPeriodoSeleccionable,
  fechaDeCorte,
  periodoDelAnio,
} from '../dominio/reglas/periodo-reporte.js';
import {
  calcularResumenAlumnos,
  calcularResumenSeccion,
} from '../dominio/reglas/resumen-asistencia.js';
import {
  ID_PERIODO_ANIO,
  type AsistenciaDelPeriodo,
  type DetalleDiarioAlumno,
  type PeriodoAcademico,
  type PeriodoDelReporte,
  type ReporteDeAsistencia,
} from '../dominio/tipos/reporte.types.js';

const SIN_ASISTENCIA: AsistenciaDelPeriodo = { alumnos: [], registros: [] };

function conSeleccionable(periodo: PeriodoAcademico, hoy: string): PeriodoDelReporte {
  return { ...periodo, seleccionable: esPeriodoSeleccionable(periodo, hoy) };
}

/**
 * @description Casos de uso del reporte de asistencia de la sección que tutorea una cuenta: el resumen
 * por alumno de un bimestre (o de todo el año) hasta hoy, y el detalle día por día para el Excel.
 */
@Injectable()
export class ReporteAsistenciaService {
  constructor(
    private readonly repositorio: RepositorioReporteAsistencia,
    private readonly seccionTutor: RepositorioSeccionTutor,
  ) {}

  /**
   * Devuelve el resumen de la sección en un periodo. Sin `periodoId` se usa el periodo en curso; con
   * `ID_PERIODO_ANIO` se acumula todo el año hasta hoy.
   *
   * @throws ForbiddenException `SIN_SECCION_TUTOR` si la cuenta no tutorea una sección.
   * @throws BadRequestException `PERIODO_INVALIDO` si el periodo no es del año activo y
   * `PERIODO_SIN_INICIAR` si todavía no ha empezado.
   */
  async consultar(cuentaId: string, periodoId?: string): Promise<ReporteDeAsistencia> {
    return (await this.armar(cuentaId, periodoId)).reporte;
  }

  /**
   * El mismo reporte que `consultar`, más el registro día por día de cada alumno.
   *
   * @throws BadRequestException `PERIODO_SIN_INICIAR` si ningún periodo ha empezado: no hay nada que
   * exportar.
   */
  async prepararExcel(
    cuentaId: string,
    periodoId?: string,
  ): Promise<{ reporte: ReporteDeAsistencia; detalle: DetalleDiarioAlumno[] }> {
    const resultado = await this.armar(cuentaId, periodoId);
    if (!resultado.reporte.periodo) {
      throw traducirErrorAsistencia(ErrorAsistencia.sinPeriodosIniciados());
    }
    return resultado;
  }

  private async armar(
    cuentaId: string,
    periodoId?: string,
  ): Promise<{ reporte: ReporteDeAsistencia; detalle: DetalleDiarioAlumno[] }> {
    try {
      const hoy = fechaEnLima(new Date());
      const seccion = await this.exigirSeccion(cuentaId);
      const { periodos, periodo, asistencia } = await this.leer(seccion, hoy, periodoId);

      const corte = periodo ? fechaDeCorte(periodo, hoy) : null;
      const alumnos = corte
        ? calcularResumenAlumnos(asistencia.alumnos, asistencia.registros, corte)
        : [];
      const detalle = corte
        ? armarDetalleDiario(asistencia.alumnos, asistencia.registros, corte)
        : [];

      return {
        reporte: {
          seccion,
          periodos: periodos.map((p) => conSeleccionable(p, hoy)),
          periodo: periodo ? conSeleccionable(periodo, hoy) : null,
          fechaCorte: corte,
          resumen: calcularResumenSeccion(alumnos),
          alumnos,
        },
        detalle,
      };
    } catch (error) {
      throw traducirErrorAsistencia(error);
    }
  }

  /**
   * Con `periodoId` los periodos y la asistencia se piden a la vez (la consulta de asistencia valida el
   * periodo por su cuenta: uno ajeno al año no devuelve filas). Sin `periodoId` hay que conocer los
   * periodos antes de saber cuál leer.
   */
  private leer(
    seccion: SeccionDelTutor,
    hoy: string,
    periodoId?: string,
  ): Promise<LecturaDelReporte> {
    return periodoId === undefined
      ? this.leerPeriodoPorDefecto(seccion, hoy)
      : this.leerPeriodoPedido(seccion, hoy, periodoId);
  }

  private async leerPeriodoPorDefecto(
    seccion: SeccionDelTutor,
    hoy: string,
  ): Promise<LecturaDelReporte> {
    const periodos = await this.repositorio.listarPeriodosDeLaSeccion(seccion.id);
    const periodo = elegirPeriodoPorDefecto(periodos, hoy);
    const asistencia = periodo
      ? await this.repositorio.leerAsistenciaDelPeriodo(seccion.id, periodo.id)
      : SIN_ASISTENCIA;
    return { periodos, periodo, asistencia };
  }

  private async leerPeriodoPedido(
    seccion: SeccionDelTutor,
    hoy: string,
    periodoId: string,
  ): Promise<LecturaDelReporte> {
    const [periodos, asistencia] = await Promise.all([
      this.repositorio.listarPeriodosDeLaSeccion(seccion.id),
      periodoId === ID_PERIODO_ANIO
        ? this.repositorio.leerAsistenciaDelAnio(seccion.id)
        : this.repositorio.leerAsistenciaDelPeriodo(seccion.id, periodoId),
    ]);
    return { periodos, periodo: periodoPedido(periodos, periodoId, hoy), asistencia };
  }

  private async exigirSeccion(cuentaId: string): Promise<SeccionDelTutor> {
    return exigirSeccionDelTutor(await this.seccionTutor.buscarSeccionDelTutor(cuentaId));
  }
}

/** Lo que se lee de la base para armar el reporte. */
interface LecturaDelReporte {
  periodos: PeriodoAcademico[];
  periodo: PeriodoAcademico | null;
  asistencia: AsistenciaDelPeriodo;
}

/** Periodo que pidió el tutor; falla si no existe, si es de otro año o si todavía no empezó. */
function periodoPedido(
  periodos: readonly PeriodoAcademico[],
  periodoId: string,
  hoy: string,
): PeriodoAcademico {
  if (periodoId === ID_PERIODO_ANIO) {
    const anio = periodoDelAnio(periodos);
    if (!anio || !esPeriodoSeleccionable(anio, hoy)) {
      throw ErrorAsistencia.sinPeriodosIniciados();
    }
    return anio;
  }

  // La base de datos devuelve el id en minúsculas, pero admite el UUID en mayúsculas al leer.
  const periodo = periodos.find((p) => p.id === periodoId.toLowerCase());
  if (!periodo) {
    throw ErrorAsistencia.periodoInvalido();
  }
  if (!esPeriodoSeleccionable(periodo, hoy)) {
    throw ErrorAsistencia.periodoSinIniciar();
  }
  return periodo;
}
