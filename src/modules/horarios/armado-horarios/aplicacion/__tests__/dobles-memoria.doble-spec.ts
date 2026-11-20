import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { HorarioEntity } from '../../dominio/modelo/horario.entity.js';
import { Jornada } from '../../dominio/modelo/jornada.js';
import { ConsultaDocentes } from '../../dominio/puertos/consulta-docentes.js';
import { ConsultaEspacios } from '../../dominio/puertos/consulta-espacios.js';
import { ConsultaEstructura } from '../../dominio/puertos/consulta-estructura.js';
import { ConsultaJornada } from '../../dominio/puertos/consulta-jornada.js';
import { ConsultaOcupacionDocente } from '../../dominio/puertos/consulta-ocupacion-docente.js';
import { ConsultaOcupacionEspacio } from '../../dominio/puertos/consulta-ocupacion-espacio.js';
import { RepositorioHorario } from '../../dominio/puertos/repositorio-horario.js';
import type {
  DocenteResumen,
  EspacioResumen,
  SeccionResumen,
} from '../../dominio/tipos/consultas.types.js';
import type {
  CursoDelGrado,
  OcupacionDocente,
  OcupacionEspacio,
} from '../../dominio/tipos/horario.types.js';
import { AdvertenciasHorarioService } from '../advertencias-horario.service.js';
import { AprobacionHorarioService } from '../aprobacion-horario.service.js';
import { ArmadoHorarioService } from '../armado-horario.service.js';
import { ConsultaHorarioService } from '../consulta-horario.service.js';
import { ContextoHorarioService } from '../contexto-horario.service.js';
import { EstadoAnioEscolar } from '../../dominio/modelo/estado-anio-escolar.js';

/**
 * Dobles en memoria de los puertos, usados solo por las pruebas de la capa de aplicación.
 */

export class RepositorioHorarioMemoria extends RepositorioHorario {
  readonly horarios = new Map<string, HorarioEntity>();
  guardados = 0;

  buscarPorSeccion(seccionId: string): Promise<HorarioEntity | null> {
    return Promise.resolve(this.horarios.get(seccionId) ?? null);
  }

  crear(seccionId: string): Promise<HorarioEntity> {
    const horario = new HorarioEntity({ id: `h-${seccionId}`, seccionId });
    this.horarios.set(seccionId, horario);
    return Promise.resolve(horario);
  }

  guardar(horario: HorarioEntity): Promise<void> {
    this.horarios.set(horario.seccionId, horario);
    this.guardados += 1;
    return Promise.resolve();
  }

  estadosPorSecciones(seccionIds: readonly string[]): Promise<ReadonlyMap<string, EstadoHorario>> {
    const estados = new Map<string, EstadoHorario>();
    for (const seccionId of seccionIds) {
      const horario = this.horarios.get(seccionId);
      if (horario) {
        estados.set(seccionId, horario.estado);
      }
    }
    return Promise.resolve(estados);
  }
}

export class ConsultaJornadaMemoria extends ConsultaJornada {
  readonly jornadas = new Map<string, Jornada>();

  obtenerPorAnio(anioEscolarId: string): Promise<Jornada | null> {
    return Promise.resolve(this.jornadas.get(anioEscolarId) ?? null);
  }
}

export class ConsultaOcupacionDocenteMemoria extends ConsultaOcupacionDocente {
  ocupaciones: OcupacionDocente[] = [];

  deDocentes(
    docenteIds: readonly string[],
    _anioEscolarId: string,
    excluirSeccionId: string,
  ): Promise<OcupacionDocente[]> {
    return Promise.resolve(
      this.ocupaciones.filter(
        (ocupacion) =>
          docenteIds.includes(ocupacion.docenteId) && ocupacion.seccionId !== excluirSeccionId,
      ),
    );
  }
}

export class ConsultaEspaciosMemoria extends ConsultaEspacios {
  readonly espacios = new Map<string, EspacioResumen>();
  /** Cuántas lecturas se hicieron, para comprobar que no se pide un espacio por vez. */
  lecturasUnitarias = 0;
  lecturasPorLote = 0;

  obtener(espacioId: string): Promise<EspacioResumen | null> {
    this.lecturasUnitarias += 1;
    return Promise.resolve(this.espacios.get(espacioId) ?? null);
  }

  obtenerVarios(espacioIds: readonly string[]): Promise<EspacioResumen[]> {
    this.lecturasPorLote += 1;
    return Promise.resolve(
      espacioIds.flatMap((id) => {
        const espacio = this.espacios.get(id);
        return espacio ? [espacio] : [];
      }),
    );
  }

  listarActivos(): Promise<EspacioResumen[]> {
    return Promise.resolve([...this.espacios.values()].filter((espacio) => espacio.activo));
  }
}

export class ConsultaOcupacionEspacioMemoria extends ConsultaOcupacionEspacio {
  ocupaciones: OcupacionEspacio[] = [];
  /** Cuántas veces se consultó: sirve para comprobar que no se consulta de más. */
  consultas = 0;

  delAnio(_anioEscolarId: string, excluirSeccionId: string): Promise<OcupacionEspacio[]> {
    this.consultas += 1;
    return Promise.resolve(
      this.ocupaciones.filter((ocupacion) => ocupacion.seccionId !== excluirSeccionId),
    );
  }
}

export class ConsultaEstructuraMemoria extends ConsultaEstructura {
  secciones: SeccionResumen[] = [];
  readonly cursos = new Map<string, CursoDelGrado[]>();
  /** Nombres de cursos que ya no pertenecen a ningún grado, para las advertencias. */
  readonly nombresExtra = new Map<string, string>();
  /** Cuántas veces se pidió la lista de secciones de un año. */
  listados = 0;

  obtenerSeccion(seccionId: string): Promise<SeccionResumen | null> {
    return Promise.resolve(this.secciones.find((s) => s.id === seccionId) ?? null);
  }

  listarSecciones(anioEscolarId: string, gradoId?: string): Promise<SeccionResumen[]> {
    this.listados += 1;
    return Promise.resolve(
      this.secciones.filter(
        (s) => s.anioEscolarId === anioEscolarId && (!gradoId || s.gradoId === gradoId),
      ),
    );
  }

  cursosDelGrado(gradoId: string): Promise<CursoDelGrado[]> {
    return Promise.resolve(this.cursos.get(gradoId) ?? []);
  }

  nombresDeCursos(componenteIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const nombres = new Map<string, string>();
    for (const id of componenteIds) {
      const nombre =
        this.nombresExtra.get(id) ??
        [...this.cursos.values()].flat().find((curso) => curso.componenteId === id)?.nombre;
      if (nombre) {
        nombres.set(id, nombre);
      }
    }
    return Promise.resolve(nombres);
  }
}

export class ConsultaDocentesMemoria extends ConsultaDocentes {
  readonly todos: DocenteResumen[] = [];
  readonly habilitados = new Map<string, DocenteResumen[]>();

  habilitadosPara(componenteId: string): Promise<DocenteResumen[]> {
    return Promise.resolve(this.habilitados.get(componenteId) ?? []);
  }

  resumenes(docenteIds: readonly string[]): Promise<DocenteResumen[]> {
    return Promise.resolve(this.todos.filter((docente) => docenteIds.includes(docente.id)));
  }

  /**
   * Imita a un docente desactivado: deja de figurar entre los habilitados de cualquier curso, pero
   * su resumen sigue existiendo, marcado como no disponible.
   */
  desactivar(docenteId: string): void {
    for (const docente of this.todos) {
      if (docente.id === docenteId) {
        docente.disponible = false;
      }
    }
    for (const [componenteId, lista] of this.habilitados) {
      this.habilitados.set(
        componenteId,
        lista.filter((docente) => docente.id !== docenteId),
      );
    }
  }
}

/**
 * Arma un escenario de ejemplo: un año con jornada de 8 franjas, dos secciones de un mismo grado,
 * dos cursos (Matemática de 2 horas y Comunicación de 1) y tres docentes habilitados.
 */
export function crearEscenario() {
  const horarios = new RepositorioHorarioMemoria();
  const jornadas = new ConsultaJornadaMemoria();
  const ocupacion = new ConsultaOcupacionDocenteMemoria();
  const estructura = new ConsultaEstructuraMemoria();
  const docentes = new ConsultaDocentesMemoria();
  const espacios = new ConsultaEspaciosMemoria();
  const ocupacionEspacio = new ConsultaOcupacionEspacioMemoria();
  const espacio = (
    id: string,
    nombre: string,
    capacidad: number,
    activo = true,
  ): EspacioResumen => ({
    id,
    nombre,
    tipo: 'AULA',
    capacidad,
    activo,
  });
  for (const e of [
    espacio('sala', 'Sala de música', 35),
    espacio('chica', 'Aula chica', 10),
    espacio('cerrada', 'Aula cerrada', 40, false),
    espacio('lab', 'Laboratorio', 40),
  ]) {
    espacios.espacios.set(e.id, e);
  }

  jornadas.jornadas.set(
    'a1',
    new Jornada(
      Array.from({ length: 8 }, (_, indice) => ({
        id: `f${indice + 1}`,
        orden: indice + 1,
        horaInicio: '08:00',
        horaFin: '08:45',
      })),
      [{ despuesDeHora: 4, duracionMin: 30 }],
    ),
  );

  const seccion = (id: string, nombre: string): SeccionResumen => ({
    id,
    nombre,
    gradoId: 'g1',
    gradoNombre: '1° Secundaria',
    anioEscolarId: 'a1',
    estadoAnio: EstadoAnioEscolar.POR_ABRIR,
    aforo: 30,
    aulaBase: { id: `aula-${id}`, nombre: `Aula ${nombre}`, capacidad: 35 },
  });
  estructura.secciones = [seccion('s1', 'A'), seccion('s2', 'B')];
  estructura.cursos.set('g1', [
    { componenteId: 'mat', nombre: 'Matemática', horasSemanales: 2 },
    { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 1 },
  ]);

  const docente = (id: string, nombre: string): DocenteResumen => ({
    id,
    nombre,
    disponible: true,
  });
  docentes.todos.push(docente('d1', 'Docente Uno'), docente('d2', 'Docente Dos'));
  docentes.todos.push(docente('d3', 'Docente Tres'));
  docentes.habilitados.set('mat', [docente('d1', 'Docente Uno'), docente('d2', 'Docente Dos')]);
  docentes.habilitados.set('com', [docente('d2', 'Docente Dos'), docente('d3', 'Docente Tres')]);

  const contexto = new ContextoHorarioService(horarios, jornadas, estructura);
  const advertencias = new AdvertenciasHorarioService(docentes, estructura);

  return {
    horarios,
    jornadas,
    ocupacion,
    estructura,
    docentes,
    espacios,
    ocupacionEspacio,
    consulta: new ConsultaHorarioService(
      contexto,
      horarios,
      estructura,
      docentes,
      ocupacion,
      advertencias,
      espacios,
      ocupacionEspacio,
    ),
    armado: new ArmadoHorarioService(
      contexto,
      horarios,
      jornadas,
      estructura,
      docentes,
      ocupacion,
      espacios,
      ocupacionEspacio,
    ),
    aprobacion: new AprobacionHorarioService(
      contexto,
      horarios,
      ocupacion,
      advertencias,
      ocupacionEspacio,
    ),
  };
}
