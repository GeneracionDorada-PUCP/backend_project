import { Injectable } from '@nestjs/common';
import { ErrorAsistencia } from '../../compartido/dominio/errores/error-asistencia.js';
import { RepositorioSeccionTutor } from '../../compartido/dominio/puertos/repositorio-seccion-tutor.js';
import { RepositorioAsistencia } from '../dominio/puertos/repositorio-asistencia.js';
import type {
  AlumnoConfirmado,
  RegistroGuardado,
  SeccionDelTutor,
} from '../dominio/tipos/asistencia.types.js';

/**
 * @description Lo que casi todos los casos de uso de la asistencia diaria necesitan: la sección que
 * tutorea una cuenta y los alumnos y registros de un día.
 */
@Injectable()
export class ContextoAsistenciaService {
  constructor(
    private readonly repositorio: RepositorioAsistencia,
    private readonly seccionTutor: RepositorioSeccionTutor,
  ) {}

  /**
   * Busca la sección que tutorea la cuenta.
   *
   * @throws ErrorAsistencia `SIN_SECCION_TUTOR` si la cuenta no tutorea una sección.
   */
  async exigirSeccion(cuentaId: string): Promise<SeccionDelTutor> {
    const seccion = await this.seccionTutor.buscarSeccionDelTutor(cuentaId);
    if (!seccion) {
      // Sin sección asignada y sin año activo dan la misma respuesta vacía en la consulta.
      throw ErrorAsistencia.sinSeccionTutor();
    }
    return seccion;
  }

  /** Alumnos y registros no dependen entre sí: se leen en paralelo. */
  async leerDia(
    seccionId: string,
    fecha: string,
  ): Promise<{ alumnos: AlumnoConfirmado[]; registros: RegistroGuardado[] }> {
    const [alumnos, registros] = await Promise.all([
      this.repositorio.listarAlumnosConfirmados(seccionId),
      this.repositorio.listarRegistros(seccionId, fecha),
    ]);
    return { alumnos, registros };
  }
}
