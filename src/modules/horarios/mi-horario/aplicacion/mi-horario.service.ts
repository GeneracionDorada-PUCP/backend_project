import { Injectable, NotFoundException } from '@nestjs/common';
import { ConsultaJornada } from '../../armado-horarios/dominio/puertos/consulta-jornada.js';
import { ConsultaMiHorario, type AnioConClases } from '../dominio/puertos/consulta-mi-horario.js';
import { ConstructorMiHorario } from '../dominio/reglas/constructor-mi-horario.js';
import type { VistaMiHorario } from './vista-mi-horario.types.js';
import { EstadoAnioEscolar } from '../../armado-horarios/dominio/modelo/estado-anio-escolar.js';

/** Días desde la aprobación durante los que la pantalla avisa que el horario cambió. */
export const VENTANA_CAMBIO_RECIENTE_DIAS = 7;

const MENSAJE_SIN_CLASES = 'Aún no tiene clases con horario aprobado';
const MENSAJE_SIN_JORNADA = 'El año escolar aún no tiene la jornada configurada';
const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * @description Caso de uso «Mi horario» (OP-H13): la semana de clases del docente con sesión, tomada
 * solo de horarios aprobados. El docente sale siempre de la cuenta de la sesión, nunca de un parámetro.
 */
@Injectable()
export class MiHorarioService {
  private readonly constructorMiHorario = new ConstructorMiHorario();

  constructor(
    private readonly consulta: ConsultaMiHorario,
    private readonly jornadas: ConsultaJornada,
  ) {}

  async obtener(
    cuentaId: string,
    anioEscolarId?: string,
    ahora: Date = new Date(),
  ): Promise<VistaMiHorario> {
    const docente = await this.consulta.docenteDeLaCuenta(cuentaId);
    if (docente === null) {
      throw new NotFoundException('No se encontró un registro de docente para su cuenta');
    }
    const docenteId = docente.id;

    const anios = await this.consulta.aniosConClasesAprobadas(docenteId);
    const elegido = anioEscolarId ?? elegirAnioPorDefecto(anios)?.id ?? null;
    const anio = anios.find((a) => a.id === elegido) ?? null;
    if (elegido === null || anio === null) {
      return vistaVacia(elegido, anios, MENSAJE_SIN_CLASES, docente.activo);
    }

    return this.armarVista(docenteId, anio, anios, ahora, docente.activo);
  }

  /** Lee las clases aprobadas del año y la jornada y arma la semana; sin jornada no hay matriz. */
  private async armarVista(
    docenteId: string,
    anio: AnioConClases,
    anios: AnioConClases[],
    ahora: Date,
    docenteActivo: boolean,
  ): Promise<VistaMiHorario> {
    const [aprobadas, jornada] = await Promise.all([
      this.consulta.clasesAprobadas(docenteId, anio.id),
      this.jornadas.obtenerPorAnio(anio.id),
    ]);

    return {
      anioEscolarId: anio.id,
      anio: anio.anio,
      anios,
      matriz: jornada ? this.constructorMiHorario.construir(aprobadas.clases, jornada) : null,
      cursos: aprobadas.cursos,
      secciones: aprobadas.secciones,
      fechaUltimaAprobacion: aprobadas.fechaUltimaAprobacion,
      cambioReciente: esReciente(aprobadas.fechaUltimaAprobacion, ahora),
      docenteActivo,
      mensaje: jornada ? null : MENSAJE_SIN_JORNADA,
    };
  }
}

/** El activo; si no hay, el por abrir más reciente; si no, el año más reciente. */
function elegirAnioPorDefecto(anios: readonly AnioConClases[]): AnioConClases | undefined {
  const masReciente = (lista: readonly AnioConClases[]): AnioConClases | undefined =>
    [...lista].sort((a, b) => b.anio - a.anio)[0];

  return (
    masReciente(anios.filter((a) => a.activo === EstadoAnioEscolar.ACTIVO)) ??
    masReciente(anios.filter((a) => a.activo === EstadoAnioEscolar.POR_ABRIR)) ??
    masReciente(anios)
  );
}

function esReciente(fecha: Date | null, ahora: Date): boolean {
  return (
    fecha !== null && ahora.getTime() - fecha.getTime() <= VENTANA_CAMBIO_RECIENTE_DIAS * DIA_MS
  );
}

function vistaVacia(
  anioEscolarId: string | null,
  anios: AnioConClases[],
  mensaje: string,
  docenteActivo: boolean,
): VistaMiHorario {
  return {
    anioEscolarId,
    anio: null,
    anios,
    matriz: null,
    cursos: [],
    secciones: [],
    fechaUltimaAprobacion: null,
    cambioReciente: false,
    docenteActivo,
    mensaje,
  };
}
