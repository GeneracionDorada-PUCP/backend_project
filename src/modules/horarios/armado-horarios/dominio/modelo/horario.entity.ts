import { AsignacionCursoEntity } from './asignacion-curso.entity.js';
import { BloqueHorarioEntity, claveCelda } from './bloque-horario.entity.js';
import { CodigoErrorHorario } from '../errores/codigo-error-horario.js';
import { DetectorCruces } from '../reglas/detector-cruces.js';
import { DiaSemana } from './dia-semana.js';
import { ErrorHorario } from '../errores/error-horario.js';
import { EstadoHorario } from './estado-horario.js';
import type {
  Advertencia,
  ClaseSolicitada,
  ContextoColocacion,
  Cruce,
  CursoDelGrado,
  OcupacionDocente,
  OcupacionEspacio,
  ResultadoCompletitud,
} from '../tipos/horario.types.js';
import type { Jornada } from './jornada.js';
import { ReglaCompletitud } from '../reglas/regla-completitud.js';
import { EstadoCurso } from './estado-curso.js';

export interface DatosHorario {
  id?: string;
  seccionId: string;
  estado?: EstadoHorario;
  asignaciones?: readonly AsignacionCursoEntity[];
  aprobadoPorId?: string | null;
  fechaAprobacion?: Date | null;
  /** Marca de la última modificación guardada; sirve para detectar ediciones simultáneas. */
  version?: string;
}

/**
 * @description Horario semanal de una sección. Reúne los cursos asignados con sus bloques y
 * aplica las reglas de armado: solo se edita en borrador, sin cruces de docente ni de sección, sin
 * pasar las horas semanales de cada curso, y solo se aprueba cuando está completo.
 */
export class HorarioEntity {
  readonly id?: string;
  readonly seccionId: string;
  readonly version?: string;

  private estadoActual: EstadoHorario;
  private readonly asignacionesActuales: AsignacionCursoEntity[];
  private aprobadorActual: string | null;
  private fechaAprobacionActual: Date | null;

  private readonly detector = new DetectorCruces();
  private readonly reglaCompletitud = new ReglaCompletitud();

  constructor(datos: DatosHorario) {
    this.id = datos.id;
    this.seccionId = datos.seccionId;
    this.version = datos.version;
    this.estadoActual = datos.estado ?? EstadoHorario.BORRADOR;
    this.asignacionesActuales = [...(datos.asignaciones ?? [])];
    this.aprobadorActual = datos.aprobadoPorId ?? null;
    this.fechaAprobacionActual = datos.fechaAprobacion ?? null;
  }

  get estado(): EstadoHorario {
    return this.estadoActual;
  }

  get asignaciones(): readonly AsignacionCursoEntity[] {
    return this.asignacionesActuales;
  }

  get aprobadoPorId(): string | null {
    return this.aprobadorActual;
  }

  get fechaAprobacion(): Date | null {
    return this.fechaAprobacionActual;
  }

  estaEnBorrador(): boolean {
    return this.estadoActual === EstadoHorario.BORRADOR;
  }

  buscarAsignacion(componenteId: string): AsignacionCursoEntity | undefined {
    return this.asignacionesActuales.find((asignacion) => asignacion.componenteId === componenteId);
  }

  /**
   * Coloca una clase: un curso con su docente en franjas consecutivas de un día. Si el curso aún
   * no estaba en el horario, lo agrega. Si hay conflictos, lanza un error con todos los cruces.
   */
  colocarClase(clase: ClaseSolicitada, contexto: ContextoColocacion): AsignacionCursoEntity {
    this.exigirBorrador();
    this.validarFranjas(clase.franjaIds, contexto.jornada);

    const existente = this.buscarAsignacion(clase.componenteId);
    this.exigirMismoDocente(existente, clase);
    this.exigirSinCruces(clase, contexto);
    this.exigirHorasSemanales(existente, clase, contexto);

    const asignacion = existente ?? this.agregarAsignacion(clase);
    // Un curso sin clases no tiene docente fijo: al colocar la primera, queda con el que se eligió.
    if (asignacion.docenteId !== clase.docenteId) {
      asignacion.reasignarDocente(clase.docenteId);
    }
    asignacion.agregarBloques(
      clase.franjaIds.map(
        (franjaId) =>
          new BloqueHorarioEntity(clase.dia, franjaId, undefined, clase.espacioId ?? null),
      ),
    );
    return asignacion;
  }

  /**
   * Cambia el espacio propio de las franjas indicadas de un día; con `null` la clase vuelve a usar el
   * aula base de la sección. Falla si alguna franja no tiene clase, si el horario está aprobado o si
   * el espacio (el propio o el aula base) ya está ocupado por otra sección en alguna de las franjas.
   */
  cambiarEspacio(
    dia: DiaSemana,
    franjaIds: readonly string[],
    espacioId: string | null,
    ocupacionEspacio: readonly OcupacionEspacio[] = [],
    aulaBaseId: string | null = null,
  ): void {
    this.exigirBorrador();

    const vacias = franjaIds.filter((franjaId) => !this.asignacionEn(dia, franjaId));
    if (vacias.length > 0) {
      throw new ErrorHorario(
        CodigoErrorHorario.CELDA_VACIA,
        'Alguna de las franjas indicadas no tiene clase',
        { franjaIds: vacias },
      );
    }

    const cruces = this.detector.detectarDeEspacio(
      espacioId ?? aulaBaseId,
      dia,
      franjaIds,
      ocupacionEspacio,
    );
    if (cruces.length > 0) {
      throw this.errorDeCruces(cruces);
    }

    for (const franjaId of franjaIds) {
      const asignacion = this.asignacionEn(dia, franjaId);
      const actual = asignacion?.bloques.find(
        (bloque) => bloque.clave === claveCelda(dia, franjaId),
      );
      asignacion?.reemplazarBloque(new BloqueHorarioEntity(dia, franjaId, actual?.id, espacioId));
    }
  }

  /** Un curso que ya tiene clases en este horario solo puede seguir con su mismo docente. */
  private exigirMismoDocente(
    existente: AsignacionCursoEntity | undefined,
    clase: ClaseSolicitada,
  ): void {
    const docenteFijoId = existente?.docenteFijo ?? null;
    if (docenteFijoId !== null && docenteFijoId !== clase.docenteId) {
      throw new ErrorHorario(
        CodigoErrorHorario.DOCENTE_DISTINTO,
        'El curso ya está asignado a otro docente en este horario',
        { docenteActualId: docenteFijoId },
      );
    }
  }

  /** La clase no puede cruzarse con otras de la sección ni con las del docente en otras secciones. */
  private exigirSinCruces(clase: ClaseSolicitada, contexto: ContextoColocacion): void {
    const cruces = [
      ...this.detector.detectar(
        { docenteId: clase.docenteId, dia: clase.dia, franjaIds: clase.franjaIds },
        this.bloquesDeLaSeccion(),
        contexto.ocupacionDocente,
      ),
      ...this.detector.detectarDeEspacio(
        clase.espacioId ?? contexto.aulaBaseId ?? null,
        clase.dia,
        clase.franjaIds,
        contexto.ocupacionEspacio ?? [],
      ),
    ];
    if (cruces.length > 0) {
      throw this.errorDeCruces(cruces);
    }
  }

  /** Las horas del curso en el horario, con la clase nueva, no pueden pasar de sus horas semanales. */
  private exigirHorasSemanales(
    existente: AsignacionCursoEntity | undefined,
    clase: ClaseSolicitada,
    contexto: ContextoColocacion,
  ): void {
    const horasActuales = existente?.cantidadBloques ?? 0;
    if (
      contexto.horasSemanales !== null &&
      horasActuales + clase.franjaIds.length > contexto.horasSemanales
    ) {
      throw new ErrorHorario(
        CodigoErrorHorario.HORAS_EXCEDIDAS,
        'La clase supera las horas semanales del curso',
        {
          horasSemanales: contexto.horasSemanales,
          horasActuales,
          horasSolicitadas: clase.franjaIds.length,
        },
      );
    }
  }

  /**
   * Libera las franjas indicadas de un día. Falla si alguna ya estaba vacía.
   */
  quitarClase(dia: DiaSemana, franjaIds: readonly string[]): void {
    this.exigirBorrador();

    const vacias = franjaIds.filter((franjaId) => !this.asignacionEn(dia, franjaId));
    if (vacias.length > 0) {
      throw new ErrorHorario(
        CodigoErrorHorario.CELDA_VACIA,
        'Alguna de las franjas indicadas no tiene clase',
        { franjaIds: vacias },
      );
    }

    for (const franjaId of franjaIds) {
      this.asignacionEn(dia, franjaId)?.retirarBloque(dia, franjaId);
    }
  }

  /**
   * Cambia el docente de un curso en todos sus bloques. Revisa los cruces del nuevo docente con
   * cada uno de ellos.
   */
  reasignarDocente(
    componenteId: string,
    nuevoDocenteId: string,
    ocupacionDocente: readonly OcupacionDocente[],
  ): void {
    this.exigirBorrador();

    const asignacion = this.buscarAsignacion(componenteId);
    if (!asignacion) {
      throw new ErrorHorario(
        CodigoErrorHorario.ASIGNACION_INEXISTENTE,
        'El curso no está asignado en este horario',
      );
    }
    if (asignacion.docenteId === nuevoDocenteId) {
      return;
    }

    const cruces = this.detector.detectarDeDocente(
      nuevoDocenteId,
      asignacion.bloques,
      ocupacionDocente,
    );
    if (cruces.length > 0) {
      throw this.errorDeCruces(cruces);
    }

    asignacion.reasignarDocente(nuevoDocenteId);
  }

  evaluarCompletitud(cursos: readonly CursoDelGrado[]): ResultadoCompletitud {
    return this.reglaCompletitud.evaluar(this.asignacionesActuales, cursos);
  }

  /**
   * Aprueba el horario. Exige que esté en borrador, sin inconsistencias con la configuración (un
   * docente que ya no está disponible o un curso que dejó de ser del grado) y completo, y vuelve a
   * revisar que ningún docente se cruce con otras secciones.
   */
  aprobar(
    aprobadorId: string,
    ahora: Date,
    cursos: readonly CursoDelGrado[],
    ocupacionDocente: readonly OcupacionDocente[],
    inconsistencias: readonly Advertencia[] = [],
    espacios: { aulaBaseId: string | null; ocupacion: readonly OcupacionEspacio[] } = {
      aulaBaseId: null,
      ocupacion: [],
    },
  ): void {
    if (!this.estaEnBorrador()) {
      throw new ErrorHorario(CodigoErrorHorario.ESTADO_INVALIDO, 'El horario ya está aprobado');
    }
    this.exigirAprobable(cursos, ocupacionDocente, inconsistencias, espacios);

    this.estadoActual = EstadoHorario.PUBLICADO;
    this.aprobadorActual = aprobadorId;
    this.fechaAprobacionActual = ahora;
  }

  /** Las condiciones para aprobar: sin inconsistencias, completo y sin cruces de docentes. */
  private exigirAprobable(
    cursos: readonly CursoDelGrado[],
    ocupacionDocente: readonly OcupacionDocente[],
    inconsistencias: readonly Advertencia[],
    espacios: { aulaBaseId: string | null; ocupacion: readonly OcupacionEspacio[] },
  ): void {
    if (inconsistencias.length > 0) {
      throw new ErrorHorario(
        CodigoErrorHorario.HORARIO_INCONSISTENTE,
        'No se puede aprobar: hay docentes no disponibles o cursos que ya no corresponden al grado',
        inconsistencias,
      );
    }

    this.exigirCompleto(cursos);
    this.exigirAulaEnCadaClase(espacios.aulaBaseId);

    const cruces = [
      ...this.asignacionesActuales.flatMap((asignacion) =>
        this.detector.detectarDeDocente(asignacion.docenteId, asignacion.bloques, ocupacionDocente),
      ),
      ...this.crucesDeEspacio(espacios.aulaBaseId, espacios.ocupacion),
    ];
    if (cruces.length > 0) {
      throw this.errorDeCruces(cruces);
    }
  }

  private exigirCompleto(cursos: readonly CursoDelGrado[]): void {
    const completitud = this.evaluarCompletitud(cursos);
    if (!completitud.completo) {
      throw new ErrorHorario(
        CodigoErrorHorario.HORARIO_INCOMPLETO,
        'No se puede aprobar: el horario está incompleto',
        completitud.cursos.filter((curso) => curso.estado !== EstadoCurso.COMPLETO),
      );
    }
  }

  /** Toda clase necesita aula: su espacio propio o, si no lo tiene, el aula base de la sección. */
  private exigirAulaEnCadaClase(aulaBaseId: string | null): void {
    if (aulaBaseId !== null) {
      return;
    }
    const sinAula = this.asignacionesActuales.flatMap((asignacion) => {
      const dias = new Map<DiaSemana, string[]>();
      for (const bloque of asignacion.bloques.filter((b) => b.espacioId === null)) {
        dias.set(bloque.dia, [...(dias.get(bloque.dia) ?? []), bloque.franjaId]);
      }
      return [...dias].map(([dia, franjaIds]) => ({
        componenteId: asignacion.componenteId,
        dia,
        franjaIds,
      }));
    });
    if (sinAula.length > 0) {
      throw new ErrorHorario(
        CodigoErrorHorario.HORARIO_SIN_AULA,
        'No se puede aprobar: hay clases sin aula. Asigne el aula base a la sección o un espacio a cada clase',
        sinAula,
      );
    }
  }

  /** Choques de cada bloque, con su espacio propio o el aula base, contra lo que ocupan otras secciones. */
  private crucesDeEspacio(
    aulaBaseId: string | null,
    ocupacion: readonly OcupacionEspacio[],
  ): Cruce[] {
    return this.asignacionesActuales.flatMap((asignacion) =>
      asignacion.bloques.flatMap((bloque) =>
        this.detector.detectarDeEspacio(
          bloque.espacioId ?? aulaBaseId,
          bloque.dia,
          [bloque.franjaId],
          ocupacion,
        ),
      ),
    );
  }

  /**
   * Devuelve un horario aprobado a borrador para poder editarlo, y limpia los datos de aprobación.
   */
  reabrir(): void {
    if (this.estadoActual !== EstadoHorario.PUBLICADO) {
      throw new ErrorHorario(CodigoErrorHorario.ESTADO_INVALIDO, 'El horario no está aprobado');
    }

    this.estadoActual = EstadoHorario.BORRADOR;
    this.aprobadorActual = null;
    this.fechaAprobacionActual = null;
  }

  private exigirBorrador(): void {
    if (!this.estaEnBorrador()) {
      throw new ErrorHorario(
        CodigoErrorHorario.HORARIO_NO_EDITABLE,
        'El horario está aprobado; reábralo para editarlo',
      );
    }
  }

  private validarFranjas(franjaIds: readonly string[], jornada: Jornada): void {
    if (franjaIds.length === 0) {
      throw new ErrorHorario(
        CodigoErrorHorario.FRANJA_INVALIDA,
        'Debe indicar al menos una franja',
      );
    }
    if (new Set(franjaIds).size !== franjaIds.length) {
      throw new ErrorHorario(CodigoErrorHorario.FRANJA_INVALIDA, 'Hay franjas repetidas');
    }

    const desconocidas = franjaIds.filter((franjaId) => !jornada.contiene(franjaId));
    if (desconocidas.length > 0) {
      throw new ErrorHorario(
        CodigoErrorHorario.FRANJA_INVALIDA,
        'Alguna franja no pertenece a la jornada del año',
        { franjaIds: desconocidas },
      );
    }

    if (!jornada.sonConsecutivas(franjaIds)) {
      throw new ErrorHorario(
        CodigoErrorHorario.BLOQUES_NO_CONTIGUOS,
        'Las franjas de una clase deben ser consecutivas',
      );
    }
  }

  private bloquesDeLaSeccion(): BloqueHorarioEntity[] {
    return this.asignacionesActuales.flatMap((asignacion) => [...asignacion.bloques]);
  }

  private asignacionEn(dia: DiaSemana, franjaId: string): AsignacionCursoEntity | undefined {
    return this.asignacionesActuales.find((asignacion) => asignacion.ocupa(dia, franjaId));
  }

  private agregarAsignacion(clase: ClaseSolicitada): AsignacionCursoEntity {
    const asignacion = new AsignacionCursoEntity(clase.componenteId, clase.docenteId);
    this.asignacionesActuales.push(asignacion);
    return asignacion;
  }

  private errorDeCruces(cruces: readonly Cruce[]): ErrorHorario {
    return new ErrorHorario(
      CodigoErrorHorario.CRUCE,
      'Hay cruces de docente, de sección o de espacio en las franjas elegidas',
      cruces,
    );
  }
}
