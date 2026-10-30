import { Injectable } from '@nestjs/common';
import { fechaEnLima } from '../../../../common/fechas/fecha-en-lima.js';
import { ErrorAsistencia } from '../../compartido/dominio/errores/error-asistencia.js';
import { RepositorioSeccionTutor } from '../../compartido/dominio/puertos/repositorio-seccion-tutor.js';
import { RepositorioAsistencia } from '../dominio/puertos/repositorio-asistencia.js';
import { clasificarFecha } from '../dominio/reglas/clasificar-fecha.js';
import { normalizarObservacion } from '../dominio/reglas/normalizar-observacion.js';
import { planificarCorreccion } from '../dominio/reglas/planificar-correccion.js';
import { validarDiaCompleto } from '../dominio/reglas/validar-dia-completo.js';
import type {
  AlumnoConfirmado,
  CambioEntrada,
  DatosRegistro,
  DiaDeAsistencia,
  RangoAnioEscolar,
  RegistroEntrada,
  RegistroGuardado,
  SeccionDelTutor,
  TipoDia,
} from '../dominio/tipos/asistencia.types.js';
import { traducirErrorAsistencia } from '../../compartido/aplicacion/traducir-error-asistencia.js';

type RegistrosPorMatricula = Map<string, DatosRegistro>;

/**
 * `clasificarFecha` no valida su entrada: un texto que no sea una fecha lo trataría como día lectivo.
 * Se exige el formato `AAAA-MM-DD` y que el día exista en el calendario (rechaza `2026-02-30`).
 */
function esFechaReal(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return false;
  }
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const instante = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    instante.getUTCFullYear() === anio &&
    instante.getUTCMonth() === mes - 1 &&
    instante.getUTCDate() === dia
  );
}

function rangoDe({ anioInicio, anioFin }: SeccionDelTutor): RangoAnioEscolar {
  return { inicio: anioInicio, fin: anioFin };
}

function indexarRegistros(registros: readonly RegistroGuardado[]): RegistrosPorMatricula {
  return new Map(
    registros.map(({ matriculaId, estado, observacion }) => [matriculaId, { estado, observacion }]),
  );
}

/**
 * Arma el día a partir de datos ya leídos o ya validados, sin volver a consultar. Los registros de
 * matrículas que no están confirmadas no aparecen en la lista, pero cuentan para `registroExiste`.
 */
function armarDia(
  seccion: SeccionDelTutor,
  fecha: string,
  tipoDia: TipoDia,
  alumnos: readonly AlumnoConfirmado[],
  registros: RegistrosPorMatricula,
): DiaDeAsistencia {
  return {
    seccion,
    fecha,
    tipoDia,
    anioEscolar: rangoDe(seccion),
    editable: tipoDia === 'HOY',
    registroExiste: registros.size > 0,
    alumnos: alumnos.map((alumno) => ({
      ...alumno,
      registro: registros.get(alumno.matriculaId) ?? null,
    })),
  };
}

/**
 * @description Casos de uso de la asistencia diaria de la sección que tutorea una cuenta: consultar
 * cualquier día, registrar el día de hoy completo y corregir lo registrado hoy. Los días pasados son
 * de solo lectura y los fines de semana no hay clases.
 */
@Injectable()
export class AsistenciaService {
  constructor(
    private readonly repositorio: RepositorioAsistencia,
    private readonly seccionTutor: RepositorioSeccionTutor,
  ) {}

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

      const seccion = await this.exigirSeccion(cuentaId);
      const tipoDia = clasificarFecha(dia, hoy, rangoDe(seccion));
      if (tipoDia === 'FUERA_DEL_ANIO' || tipoDia === 'SIN_CLASES' || tipoDia === 'FUTURO') {
        return armarDia(seccion, dia, tipoDia, [], new Map());
      }

      const { alumnos, registros } = await this.leerDia(seccion.id, dia);
      return armarDia(seccion, dia, tipoDia, alumnos, indexarRegistros(registros));
    } catch (error) {
      throw traducirErrorAsistencia(error);
    }
  }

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
      const { seccion, hoy } = await this.prepararEscritura(cuentaId);
      const entradas = registros.map<RegistroEntrada>((registro) => ({
        ...registro,
        observacion: normalizarObservacion(registro.observacion),
      }));

      const { alumnos, registros: guardados } = await this.leerDia(seccion.id, hoy);
      if (guardados.length > 0) {
        throw ErrorAsistencia.registroYaExiste();
      }
      validarDiaCompleto(
        alumnos.map((alumno) => alumno.matriculaId),
        entradas,
      );

      await this.repositorio.crearRegistros(hoy, entradas);

      return armarDia(
        seccion,
        hoy,
        'HOY',
        alumnos,
        new Map(entradas.map((entrada) => [entrada.matriculaId, aDatos(entrada)])),
      );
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
      const { seccion, hoy } = await this.prepararEscritura(cuentaId);
      this.exigirSinRepetidos(cambios);

      const { alumnos, registros: guardados } = await this.leerDia(seccion.id, hoy);
      if (guardados.length === 0) {
        throw ErrorAsistencia.registroNoExiste();
      }

      const registros = indexarRegistros(guardados);
      const plan = planificarCorreccion(
        registros,
        new Set(alumnos.map((alumno) => alumno.matriculaId)),
        cambios,
      );

      if (plan.crear.length > 0 || plan.actualizar.length > 0) {
        await this.repositorio.corregirRegistros(hoy, plan);
      }

      for (const { matriculaId, estado, observacion } of plan.actualizar) {
        // Seguro: el plan solo actualiza matrículas que ya tienen registro.
        const previo = registros.get(matriculaId)!;
        registros.set(matriculaId, {
          estado: estado ?? previo.estado,
          observacion: observacion === undefined ? previo.observacion : observacion,
        });
      }
      for (const nuevo of plan.crear) {
        registros.set(nuevo.matriculaId, aDatos(nuevo));
      }

      return armarDia(seccion, hoy, 'HOY', alumnos, registros);
    } catch (error) {
      throw traducirErrorAsistencia(error);
    }
  }

  private async exigirSeccion(cuentaId: string): Promise<SeccionDelTutor> {
    const seccion = await this.seccionTutor.buscarSeccionDelTutor(cuentaId);
    if (!seccion) {
      // Sin sección asignada y sin año activo dan la misma respuesta vacía en la consulta.
      throw ErrorAsistencia.sinSeccionTutor();
    }
    return seccion;
  }

  /** Las escrituras son siempre sobre hoy en Lima, dentro del año escolar y en días con clases. */
  private async prepararEscritura(
    cuentaId: string,
  ): Promise<{ seccion: SeccionDelTutor; hoy: string }> {
    const hoy = fechaEnLima(new Date());
    const seccion = await this.exigirSeccion(cuentaId);
    // Fuera del año se evalúa antes que el fin de semana: es el motivo más general.
    const tipoHoy = clasificarFecha(hoy, hoy, rangoDe(seccion));
    if (tipoHoy === 'FUERA_DEL_ANIO') {
      throw ErrorAsistencia.fueraDelAnio(seccion.anioInicio, seccion.anioFin);
    }
    if (tipoHoy === 'SIN_CLASES') {
      throw ErrorAsistencia.sinClasesHoy();
    }
    return { seccion, hoy };
  }

  /** Alumnos y registros no dependen entre sí: se leen en paralelo. */
  private async leerDia(
    seccionId: string,
    fecha: string,
  ): Promise<{ alumnos: AlumnoConfirmado[]; registros: RegistroGuardado[] }> {
    const [alumnos, registros] = await Promise.all([
      this.repositorio.listarAlumnosConfirmados(seccionId),
      this.repositorio.listarRegistros(seccionId, fecha),
    ]);
    return { alumnos, registros };
  }

  /** `planificarCorreccion` no distingue cambios repetidos de una misma matrícula. */
  private exigirSinRepetidos(cambios: readonly CambioEntrada[]): void {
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
}

function aDatos({ estado, observacion }: RegistroEntrada): DatosRegistro {
  return { estado, observacion: observacion ?? null };
}
