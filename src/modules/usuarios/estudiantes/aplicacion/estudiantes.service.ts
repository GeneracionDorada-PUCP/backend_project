import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { estadoDeEstudiante } from '../../dominio/estado-persona.js';
import { cambiosDePersona } from '../../personas/dominio/reglas/cambios-persona.js';
import { ConsultaMatriculaVigente } from '../dominio/consulta-matricula-vigente.js';
import { EstudianteEntity } from '../dominio/estudiante.entity.js';
import type {
  DatosActualizacionEstudiante,
  FiltroEstudiante,
} from '../dominio/estudiante.types.js';
import { RepositorioEstudiantes } from '../dominio/puertos/repositorio-estudiantes.js';

/**
 * @description Servicio de los estudiantes: consulta con el estado que se muestra, y edición de sus datos personales,
 * su código y su vínculo con un apoderado. Las reglas viven aquí; la base de datos queda detrás de los puertos.
 */
@Injectable()
export class EstudiantesService {
  constructor(
    private readonly repositorio: RepositorioEstudiantes,
    private readonly matriculasVigentes: ConsultaMatriculaVigente,
  ) {}

  /**
   * Obtiene la lista de estudiantes registrados (excluyendo eliminados lógicamente)
   */
  async findAll(filtro?: FiltroEstudiante): Promise<EstudianteEntity[]> {
    const estudiantes = await this.repositorio.listar(filtro);
    const { hayAnioActivo, vigentes } = await this.matriculasVigentes.deEstudiantes(
      estudiantes.map((estudiante) => estudiante.id),
    );
    return estudiantes.map((estudiante) => this.conEstado(estudiante, hayAnioActivo, vigentes));
  }

  /**
   * Busca un estudiante por su ID, con el estado que se muestra
   */
  async findOne(id: string): Promise<EstudianteEntity> {
    const estudiante = await this.leerUno(id);
    const { hayAnioActivo, vigentes } = await this.matriculasVigentes.deEstudiantes([
      estudiante.id,
    ]);
    return this.conEstado(estudiante, hayAnioActivo, vigentes);
  }

  /** Estado que se muestra: activo si tiene matrícula vigente en el año activo; sin año activo, ninguno. */
  private conEstado(
    estudiante: EstudianteEntity,
    hayAnioActivo: boolean,
    vigentes: ReadonlySet<string>,
  ): EstudianteEntity {
    estudiante.estado = estadoDeEstudiante(hayAnioActivo ? vigentes.has(estudiante.id) : null);
    return estudiante;
  }

  /** Lee un estudiante no eliminado; las operaciones internas la usan para no calcular el estado. */
  private async leerUno(id: string): Promise<EstudianteEntity> {
    const estudiante = await this.repositorio.obtener(id);
    if (!estudiante) {
      throw new NotFoundException(`Estudiante con ID '${id}' no encontrado`);
    }
    return estudiante;
  }

  /**
   * Actualiza los datos de un estudiante
   */
  async update(id: string, dto: DatosActualizacionEstudiante): Promise<EstudianteEntity> {
    const estudianteActual = await this.leerUno(id);
    await this.validarCambios(estudianteActual, dto);

    await this.repositorio.guardarCambios(
      id,
      estudianteActual.persona.id,
      cambiosDePersona(dto),
      dto.codigoEstudiante?.trim(),
      dto.apoderadoId === undefined
        ? undefined
        : {
            apoderadoId: dto.apoderadoId,
            parentesco: dto.parentesco,
            esPrincipal: dto.esPrincipal,
          },
    );

    return this.leerUno(id);
  }

  /** Rechaza un código o un DNI nuevos que ya existen y un apoderado a vincular que no existe. */
  private async validarCambios(
    actual: EstudianteEntity,
    dto: DatosActualizacionEstudiante,
  ): Promise<void> {
    if (
      dto.codigoEstudiante &&
      dto.codigoEstudiante !== actual.codigoEstudiante &&
      (await this.repositorio.codigoEnUso(dto.codigoEstudiante))
    ) {
      throw new ConflictException(
        `Ya existe un estudiante registrado con el código '${dto.codigoEstudiante}'`,
      );
    }
    if (dto.dni && dto.dni !== actual.persona.dni && (await this.repositorio.dniEnUso(dto.dni))) {
      throw new ConflictException(`Ya existe una persona registrada con el DNI '${dto.dni}'`);
    }
    if (dto.apoderadoId && !(await this.repositorio.apoderadoExiste(dto.apoderadoId))) {
      throw new NotFoundException(`El apoderado con ID '${dto.apoderadoId}' no existe`);
    }
  }
}
