import type {
  AlumnoConfirmado,
  CambioEntrada,
  DatosRegistro,
  DiaDeAsistencia,
  PlanCorreccion,
  RegistroEntrada,
  RegistroGuardado,
  SeccionDelTutor,
  TipoDia,
} from '../tipos/asistencia.types.js';
import { ErrorAsistencia } from '../../../compartido/dominio/errores/error-asistencia.js';
import { clasificarFecha } from '../reglas/clasificar-fecha.js';
import { normalizarObservacion } from '../reglas/normalizar-observacion.js';
import { planificarCorreccion } from '../reglas/planificar-correccion.js';
import { validarDiaCompleto } from '../reglas/validar-dia-completo.js';

/**
 * @description Un día de asistencia de una sección: los alumnos con matrícula confirmada y los registros
 * guardados de esa fecha. Reúne el estado del día y las reglas sobre él; no lee ni escribe en la base:
 * quien lo usa lo carga con lo que leyó y entrega al repositorio lo que la entidad indique escribir.
 *
 * El tipo de día se calcula una sola vez al abrirlo, con la fecha de hoy que recibe: la entidad no
 * vuelve a mirar el reloj.
 */
export class DiaAsistencia {
  private alumnos: readonly AlumnoConfirmado[] = [];
  private registros = new Map<string, DatosRegistro>();

  private constructor(
    readonly seccion: SeccionDelTutor,
    readonly fecha: string,
    readonly tipoDia: TipoDia,
  ) {}

  /**
   * Abre el día de una sección y lo clasifica frente a hoy y al año escolar de la sección.
   *
   * @param fecha Fecha del día, `AAAA-MM-DD`.
   * @param hoy Fecha actual en la zona horaria del colegio, `AAAA-MM-DD`.
   */
  static abrir(seccion: SeccionDelTutor, fecha: string, hoy: string): DiaAsistencia {
    const tipoDia = clasificarFecha(fecha, hoy, {
      inicio: seccion.anioInicio,
      fin: seccion.anioFin,
    });
    return new DiaAsistencia(seccion, fecha, tipoDia);
  }

  /** Verdadero en hoy y en los días pasados: son los únicos que tienen alumnos y registros que leer. */
  get tieneDatos(): boolean {
    return this.tipoDia === 'HOY' || this.tipoDia === 'PASADO';
  }

  /** Solo el día de hoy admite registrar y corregir. */
  get editable(): boolean {
    return this.tipoDia === 'HOY';
  }

  /**
   * Exige que el día sea uno donde se puede escribir. Solo se usa con la fecha de hoy: fuera del año
   * escolar no se registra nada y los fines de semana no hay clases. Fuera del año se evalúa antes que
   * el fin de semana porque es el motivo más general. No necesita datos cargados, así que se puede
   * comprobar antes de leer la base.
   *
   * @throws ErrorAsistencia `FUERA_DEL_ANIO` o `SIN_CLASES_HOY`.
   */
  exigirEscritura(): void {
    if (this.tipoDia === 'FUERA_DEL_ANIO') {
      throw ErrorAsistencia.fueraDelAnio(this.seccion.anioInicio, this.seccion.anioFin);
    }
    if (this.tipoDia === 'SIN_CLASES') {
      throw ErrorAsistencia.sinClasesHoy();
    }
  }

  /**
   * Carga lo leído de la base. Los registros pueden incluir los de matrículas que ya no están
   * confirmadas: cuentan como registros del día pero no aparecen entre los alumnos.
   */
  cargar(alumnos: readonly AlumnoConfirmado[], registros: readonly RegistroGuardado[]): void {
    this.alumnos = [...alumnos];
    this.registros = new Map(
      registros.map(({ matriculaId, estado, observacion }) => [
        matriculaId,
        { estado, observacion },
      ]),
    );
  }

  /**
   * Registra la asistencia del día completo: una sola vez y con cada alumno confirmado exactamente una
   * vez. Normaliza las observaciones y deja el día con esos registros solo si todo es válido. Devuelve
   * lo que hay que insertar, que quien usa la entidad entrega al repositorio.
   *
   * @throws ErrorAsistencia `REGISTRO_YA_EXISTE` si el día ya tiene registros (también los de matrículas
   * que ya no están confirmadas), `SECCION_SIN_ALUMNOS` o `ALUMNOS_INCOMPLETOS`.
   */
  registrar(entradas: readonly RegistroEntrada[]): RegistroEntrada[] {
    if (this.registros.size > 0) {
      throw ErrorAsistencia.registroYaExiste();
    }
    const aEscribir = entradas.map<RegistroEntrada>((entrada) => ({
      ...entrada,
      observacion: normalizarObservacion(entrada.observacion),
    }));
    validarDiaCompleto(
      this.alumnos.map((alumno) => alumno.matriculaId),
      aEscribir,
    );
    this.registros = new Map(
      aEscribir.map(({ matriculaId, estado, observacion }) => [
        matriculaId,
        { estado, observacion: observacion ?? null },
      ]),
    );
    return aEscribir;
  }

  /**
   * Exige que ninguna matrícula se repita entre los cambios, porque la planificación no distingue
   * cambios repetidos de una misma matrícula. No necesita datos cargados, así que se puede comprobar
   * antes de leer la base.
   *
   * @throws ErrorAsistencia `ALUMNOS_INCOMPLETOS` con las matrículas repetidas.
   */
  static exigirSinRepetidos(cambios: readonly CambioEntrada[]): void {
    const vistas = new Set<string>();
    const repetidas = new Set<string>();
    for (const { matriculaId } of cambios) {
      if (vistas.has(matriculaId)) {
        repetidas.add(matriculaId);
      }
      vistas.add(matriculaId);
    }
    if (repetidas.size > 0) {
      throw ErrorAsistencia.alumnosIncompletos([], [...repetidas]);
    }
  }

  /**
   * Corrige la asistencia del día: cambia estado u observación de los alumnos indicados y agrega a
   * quienes se confirmaron después de guardar. Solo planifica lo que cambia, deja el día con ese plan
   * aplicado únicamente si todos los cambios son válidos y lo devuelve para que se entregue al
   * repositorio. Los registros de matrículas que ya no están confirmadas se dejan intactos.
   *
   * @throws ErrorAsistencia `REGISTRO_NO_EXISTE` si el día todavía no tiene registros,
   * `MATRICULA_AJENA` o `ESTADO_OBLIGATORIO`.
   */
  corregir(cambios: readonly CambioEntrada[]): PlanCorreccion {
    if (this.registros.size === 0) {
      throw ErrorAsistencia.registroNoExiste();
    }
    const plan = planificarCorreccion(
      this.registros,
      new Set(this.alumnos.map((alumno) => alumno.matriculaId)),
      cambios,
    );
    for (const { matriculaId, estado, observacion } of plan.actualizar) {
      // Seguro: el plan solo actualiza matrículas que ya tienen registro.
      const previo = this.registros.get(matriculaId)!;
      this.registros.set(matriculaId, {
        estado: estado ?? previo.estado,
        observacion: observacion === undefined ? previo.observacion : observacion,
      });
    }
    for (const { matriculaId, estado, observacion } of plan.crear) {
      this.registros.set(matriculaId, { estado, observacion: observacion ?? null });
    }
    return plan;
  }

  /** Arma la vista del día para la respuesta, a partir del mismo estado que se guarda. */
  aVista(): DiaDeAsistencia {
    return {
      seccion: this.seccion,
      fecha: this.fecha,
      tipoDia: this.tipoDia,
      anioEscolar: { inicio: this.seccion.anioInicio, fin: this.seccion.anioFin },
      editable: this.editable,
      registroExiste: this.registros.size > 0,
      alumnos: this.alumnos.map((alumno) => ({
        ...alumno,
        registro: this.registros.get(alumno.matriculaId) ?? null,
      })),
    };
  }
}
