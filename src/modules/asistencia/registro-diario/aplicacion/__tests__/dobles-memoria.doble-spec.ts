import { HttpException } from '@nestjs/common';
import { RepositorioSeccionTutor } from '../../../compartido/dominio/puertos/repositorio-seccion-tutor.js';
import { RepositorioAsistencia } from '../../dominio/puertos/repositorio-asistencia.js';
import type { planificarCorreccion } from '../../dominio/reglas/planificar-correccion.js';
import type {
  AlumnoConfirmado,
  RegistroEntrada,
  RegistroGuardado,
  SeccionDelTutor,
} from '../../dominio/tipos/asistencia.types.js';

/**
 * Dobles en memoria y datos de ejemplo de las pruebas de los servicios del registro diario de
 * asistencia: un repositorio que cuenta las llamadas y guarda lo que recibe.
 */

export const CUENTA_ID = 'cuenta-tutor';
export const SECCION: SeccionDelTutor = {
  id: 'seccion-1',
  nombre: 'A',
  grado: '3.° de secundaria',
  anioInicio: '2026-03-01',
  anioFin: '2026-12-20',
  tutorActivo: true,
};
export const ANIO_ESCOLAR = { inicio: '2026-03-01', fin: '2026-12-20' };

// Lunes 26 de octubre de 2026, 10:00 en Lima.
export const LUNES_15_UTC = new Date('2026-10-26T15:00:00Z');
export const HOY = '2026-10-26';

export function alumno(matriculaId: string, apellidoPaterno: string): AlumnoConfirmado {
  return {
    matriculaId,
    nombres: 'Ana',
    apellidoPaterno,
    apellidoMaterno: null,
    dni: `DNI-${matriculaId}`,
  };
}

export const ALUMNOS = [alumno('m1', 'Alva'), alumno('m2', 'Bravo'), alumno('m3', 'Cueva')];

export type Plan = ReturnType<typeof planificarCorreccion>;

/** Entrega la sección del repositorio en memoria, que cuenta cada consulta. */
export class SeccionTutorEnMemoria extends RepositorioSeccionTutor {
  constructor(private readonly memoria: RepositorioEnMemoria) {
    super();
  }

  buscarSeccionDelTutor(): Promise<SeccionDelTutor | null> {
    return this.memoria.buscarSeccionDelTutor();
  }
}

/** Repositorio en memoria que cuenta las llamadas y guarda lo que recibe. */
export class RepositorioEnMemoria extends RepositorioAsistencia {
  seccion: SeccionDelTutor | null = SECCION;
  alumnos: AlumnoConfirmado[] = [...ALUMNOS];
  registros: RegistroGuardado[] = [];
  /** Fecha a la que pertenecen `registros`; para cualquier otra fecha no hay registros. */
  fechaDeRegistros = HOY;
  errorAlCrear: Error | null = null;

  llamadas = { seccion: 0, alumnos: 0, registros: 0, crear: 0, corregir: 0 };
  creados: RegistroEntrada[] = [];
  planes: Plan[] = [];

  buscarSeccionDelTutor(): Promise<SeccionDelTutor | null> {
    this.llamadas.seccion++;
    return Promise.resolve(this.seccion);
  }

  listarAlumnosConfirmados(): Promise<AlumnoConfirmado[]> {
    this.llamadas.alumnos++;
    return Promise.resolve(this.alumnos);
  }

  listarRegistros(_seccionId: string, fecha: string): Promise<RegistroGuardado[]> {
    this.llamadas.registros++;
    return Promise.resolve(fecha === this.fechaDeRegistros ? this.registros : []);
  }

  crearRegistros(_fecha: string, registros: readonly RegistroEntrada[]): Promise<void> {
    this.llamadas.crear++;
    if (this.errorAlCrear) {
      return Promise.reject(this.errorAlCrear);
    }
    this.creados = [...registros];
    return Promise.resolve();
  }

  corregirRegistros(_fecha: string, plan: Plan): Promise<void> {
    this.llamadas.corregir++;
    this.planes.push(plan);
    return Promise.resolve();
  }
}

export async function capturar(promesa: Promise<unknown>): Promise<HttpException> {
  try {
    await promesa;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Se esperaba una excepción');
}

export function codigoDe(excepcion: HttpException): unknown {
  return (excepcion.getResponse() as { codigo: string }).codigo;
}
