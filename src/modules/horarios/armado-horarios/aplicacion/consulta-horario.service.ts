import { Injectable, NotFoundException } from '@nestjs/common';
import { DiaSemana } from '../dominio/modelo/dia-semana.js';
import { ConsultaDocentes } from '../dominio/puertos/consulta-docentes.js';
import { ConsultaEspacios } from '../dominio/puertos/consulta-espacios.js';
import { ConsultaEstructura } from '../dominio/puertos/consulta-estructura.js';
import { ConsultaOcupacionDocente } from '../dominio/puertos/consulta-ocupacion-docente.js';
import { ConsultaOcupacionEspacio } from '../dominio/puertos/consulta-ocupacion-espacio.js';
import { RepositorioHorario } from '../dominio/puertos/repositorio-horario.js';
import { ConstructorMatriz } from '../dominio/reglas/constructor-matriz.js';
import { DetectorCruces } from '../dominio/reglas/detector-cruces.js';
import type { EspacioResumen, SeccionResumen } from '../dominio/tipos/consultas.types.js';
import type { Cruce } from '../dominio/tipos/horario.types.js';
import { AdvertenciasHorarioService } from './advertencias-horario.service.js';
import { ContextoHorarioService, type ContextoHorario } from './contexto-horario.service.js';
import type {
  DisponibilidadDocente,
  EspacioNoDisponible,
  SeccionConEstadoHorario,
  VistaDisponibilidad,
  VistaDocentesCurso,
  VistaEspacios,
  VistaHorario,
} from './vista-horario.types.js';

/**
 * @description Casos de uso de consulta del armado de horarios: elegir una sección, ver su matriz
 * y saber qué docentes están disponibles para colocar un curso.
 */
@Injectable()
export class ConsultaHorarioService {
  private readonly constructorMatriz = new ConstructorMatriz();
  private readonly detector = new DetectorCruces();

  constructor(
    private readonly contexto: ContextoHorarioService,
    private readonly horarios: RepositorioHorario,
    private readonly estructura: ConsultaEstructura,
    private readonly docentes: ConsultaDocentes,
    private readonly ocupacion: ConsultaOcupacionDocente,
    private readonly advertencias: AdvertenciasHorarioService,
    private readonly espacios: ConsultaEspacios,
    private readonly ocupacionEspacio: ConsultaOcupacionEspacio,
  ) {}

  /**
   * Lista las secciones de un año (y opcionalmente de un grado) con el estado de su horario.
   */
  async listarSecciones(
    anioEscolarId: string,
    gradoId?: string,
  ): Promise<SeccionConEstadoHorario[]> {
    const secciones = await this.estructura.listarSecciones(anioEscolarId, gradoId);
    const estados = await this.horarios.estadosPorSecciones(secciones.map((s) => s.id));

    return secciones.map((seccion) => ({
      seccion,
      estadoHorario: estados.get(seccion.id) ?? null,
    }));
  }

  /**
   * Devuelve el horario de una sección listo para mostrar. Si la sección aún no tiene horario,
   * lo indica con `existe: false`.
   */
  async obtenerMatriz(seccionId: string): Promise<VistaHorario> {
    return this.vistaDe(await this.contexto.cargar(seccionId));
  }

  /**
   * Arma la vista del horario con un contexto que quien llama ya tiene cargado. Después de guardar
   * un cambio sirve para responder sin volver a leer la sección, la jornada, el horario ni los
   * cursos: el horario del contexto ya refleja lo guardado.
   */
  async vistaDe(contexto: ContextoHorario): Promise<VistaHorario> {
    const { seccion, horario, jornada, cursos } = contexto;

    if (!horario) {
      return vistaSinHorario(seccion);
    }

    const completitud = horario.evaluarCompletitud(cursos);
    const docentes = await this.docentes.resumenes(docentesConClases(horario));

    return {
      seccion,
      existe: true,
      estado: horario.estado,
      aprobadoPorId: horario.aprobadoPorId,
      fechaAprobacion: horario.fechaAprobacion,
      matriz: this.constructorMatriz.construir(horario.asignaciones, jornada, {
        aulaBase: seccion.aulaBase ?? null,
        nombresEspacios: await this.nombresDeEspacios(horario),
      }),
      cursos: completitud.cursos,
      docentes,
      advertencias: await this.advertencias.evaluar(horario, cursos, docentes),
      completo: completitud.completo,
    };
  }

  /** Nombre de cada espacio propio que usan las clases del horario, aunque ya esté desactivado. */
  private async nombresDeEspacios(
    horario: NonNullable<ContextoHorario['horario']>,
  ): Promise<Map<string, string>> {
    const ids = new Set(
      horario.asignaciones.flatMap((a) =>
        a.bloques.flatMap((bloque) => (bloque.espacioId ? [bloque.espacioId] : [])),
      ),
    );
    const espacios = await Promise.all([...ids].map((id) => this.espacios.obtener(id)));
    return new Map(espacios.flatMap((e) => (e ? [[e.id, e.nombre] as const] : [])));
  }

  /**
   * Indica qué docentes pueden dictar un curso en las franjas elegidas y cuáles tendrían un cruce.
   */
  async consultarDisponibilidad(
    seccionId: string,
    componenteId: string,
    dia: DiaSemana,
    franjaIds: readonly string[],
  ): Promise<VistaDisponibilidad> {
    const { seccion, horario, cursos } = await this.contexto.cargarParaEscritura(seccionId);
    this.contexto.exigirCursoDelGrado(cursos, componenteId);

    const habilitados = await this.docentes.habilitadosPara(componenteId);
    const docenteFijoId = horario.buscarAsignacion(componenteId)?.docenteFijo ?? null;
    const candidatos = docenteFijoId
      ? habilitados.filter((docente) => docente.id === docenteFijoId)
      : habilitados;

    const bloquesSeccion = horario.asignaciones.flatMap((a) => [...a.bloques]);
    const ocupacion = await this.ocupacion.deDocentes(
      candidatos.map((docente) => docente.id),
      seccion.anioEscolarId,
      seccionId,
    );

    const docentes: DisponibilidadDocente[] = candidatos.map((docente) => ({
      docente,
      cruces: this.detector.detectarDeDocenteEnFranjas(docente.id, dia, franjaIds, ocupacion),
    }));

    return {
      docenteFijoId,
      crucesSeccion: this.detector.detectarDeSeccion(dia, franjaIds, bloquesSeccion),
      docentes,
    };
  }

  /**
   * Lista los docentes habilitados para un curso con los cruces que tendría cada uno en todas las
   * clases que el curso ya tiene en el horario. Sirve para elegir el nuevo docente al cambiarlo: a
   * diferencia de la disponibilidad para una clase nueva, no se limita al docente actual.
   */
  async consultarDocentesDeCurso(
    seccionId: string,
    componenteId: string,
  ): Promise<VistaDocentesCurso> {
    const { seccion, horario, cursos } = await this.contexto.cargarParaEscritura(seccionId);
    this.contexto.exigirCursoDelGrado(cursos, componenteId);

    const habilitados = await this.docentes.habilitadosPara(componenteId);
    const asignacion = horario.buscarAsignacion(componenteId);
    const bloquesDelCurso = asignacion?.bloques ?? [];
    const ocupacion = await this.ocupacion.deDocentes(
      habilitados.map((docente) => docente.id),
      seccion.anioEscolarId,
      seccionId,
    );

    return {
      docenteActualId: asignacion?.docenteFijo ?? null,
      docentes: habilitados.map((docente) => ({
        docente,
        cruces: this.detector.detectarDeDocente(docente.id, bloquesDelCurso, ocupacion),
      })),
    };
  }

  /**
   * Espacios que se pueden elegir para una clase de un día y unas franjas. Un espacio activo se ofrece si
   * alcanza para el aforo de la sección y ninguna otra sección lo ocupa en esas franjas; los demás se
   * devuelven aparte con su motivo. El aula base de la sección no se repite: es la opción por defecto.
   */
  async espaciosDisponibles(
    seccionId: string,
    dia: DiaSemana,
    franjaIds: readonly string[],
  ): Promise<VistaEspacios> {
    // Solo hace falta la sección: la jornada, el horario y los cursos no intervienen y cada lectura cuesta un viaje a la base.
    const [seccion, activos] = await Promise.all([
      this.seccionDe(seccionId),
      this.espacios.listarActivos(),
    ]);
    const aulaBaseId = seccion.aulaBase?.id ?? null;
    const ocupacion = await this.ocupacionEspacio.delAnio(seccion.anioEscolarId, seccionId);

    const disponibles = [];
    const noDisponibles: EspacioNoDisponible[] = [];
    for (const espacio of activos.filter((candidato) => candidato.id !== aulaBaseId)) {
      if (espacio.capacidad < seccion.aforo) {
        noDisponibles.push({
          espacio,
          motivo: {
            codigo: 'CAPACIDAD_INSUFICIENTE',
            mensaje: `Capacidad ${espacio.capacidad}, la sección necesita ${seccion.aforo}`,
          },
        });
        continue;
      }
      const cruce = this.detector.detectarDeEspacio(espacio.id, dia, franjaIds, ocupacion)[0];
      if (cruce) {
        noDisponibles.push({
          espacio,
          motivo: { codigo: 'OCUPADO', mensaje: '', seccionId: cruce.seccionId },
        });
        continue;
      }
      disponibles.push(espacio);
    }

    const cruceAulaBase = this.detector.detectarDeEspacio(aulaBaseId, dia, franjaIds, ocupacion)[0];
    return this.conNombresDeOcupantes(seccion, disponibles, noDisponibles, cruceAulaBase);
  }

  /** La sección sin leer nada más; 404 si no existe. */
  private async seccionDe(seccionId: string): Promise<SeccionResumen> {
    const seccion = await this.estructura.obtenerSeccion(seccionId);
    if (!seccion) {
      throw new NotFoundException(`La sección '${seccionId}' no existe`);
    }
    return seccion;
  }

  /**
   * Pone «quién» ocupa cada espacio. La lista de secciones del año solo se lee si de verdad hay algún
   * espacio ocupado: sin choques no hace falta ningún nombre.
   */
  private async conNombresDeOcupantes(
    seccion: SeccionResumen,
    disponibles: readonly EspacioResumen[],
    noDisponibles: readonly EspacioNoDisponible[],
    cruceAulaBase: Cruce | undefined,
  ): Promise<VistaEspacios> {
    const hayOcupados =
      cruceAulaBase !== undefined || noDisponibles.some((i) => i.motivo.codigo === 'OCUPADO');
    const secciones = hayOcupados
      ? await this.estructura.listarSecciones(seccion.anioEscolarId)
      : [];
    const ocupante = (id: string | undefined): string => {
      const otra = secciones.find((s) => s.id === id);
      return otra ? `${otra.gradoNombre} ${otra.nombre}` : 'otra sección';
    };

    return {
      aulaBase: seccion.aulaBase ?? null,
      aulaBaseOcupada: cruceAulaBase
        ? {
            seccionId: cruceAulaBase.seccionId,
            mensaje: `Ocupada por ${ocupante(cruceAulaBase.seccionId)}`,
          }
        : null,
      disponibles,
      noDisponibles: noDisponibles.map((item) => conMensajeDeOcupante(item, ocupante)),
    };
  }
}

/** Un espacio ocupado dice por quién; los demás motivos quedan como están. */
function conMensajeDeOcupante(
  item: EspacioNoDisponible,
  ocupante: (seccionId: string | undefined) => string,
): EspacioNoDisponible {
  return item.motivo.codigo === 'OCUPADO'
    ? {
        ...item,
        motivo: { ...item.motivo, mensaje: `Ocupado por ${ocupante(item.motivo.seccionId)}` },
      }
    : item;
}

/** La vista de una sección que todavía no tiene horario. */
function vistaSinHorario(seccion: ContextoHorario['seccion']): VistaHorario {
  return {
    seccion,
    existe: false,
    estado: null,
    aprobadoPorId: null,
    fechaAprobacion: null,
    matriz: null,
    cursos: [],
    docentes: [],
    advertencias: [],
    completo: false,
  };
}

/** Solo cuentan los docentes con alguna clase: un curso sin clases no queda asignado a nadie. */
function docentesConClases(horario: NonNullable<ContextoHorario['horario']>): string[] {
  return [
    ...new Set(horario.asignaciones.filter((a) => a.cantidadBloques > 0).map((a) => a.docenteId)),
  ];
}
