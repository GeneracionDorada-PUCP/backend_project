import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { cambiosDePersona } from '../../personas/dominio/reglas/cambios-persona.js';
import { ApoderadoEntity } from '../dominio/apoderado.entity.js';
import type { DatosActualizacionApoderado, FiltroApoderado } from '../dominio/apoderado.types.js';
import { RepositorioApoderados } from '../dominio/puertos/repositorio-apoderados.js';

/**
 * @description Servicio de los apoderados: consulta, y edición de sus datos personales y de su vínculo con un estudiante.
 * Las reglas viven aquí; la base de datos queda detrás de `RepositorioApoderados`.
 */
@Injectable()
export class ApoderadosService {
  constructor(private readonly repositorio: RepositorioApoderados) {}

  /**
   * Obtiene la lista de apoderados registrados (excluyendo eliminados lógicamente)
   */
  findAll(filtro?: FiltroApoderado): Promise<ApoderadoEntity[]> {
    return this.repositorio.listar(filtro);
  }

  /**
   * Busca un apoderado por su ID
   */
  async findOne(id: string): Promise<ApoderadoEntity> {
    const apoderado = await this.repositorio.obtener(id);
    if (!apoderado) {
      throw new NotFoundException(`Apoderado con ID '${id}' no encontrado`);
    }
    return apoderado;
  }

  /**
   * Actualiza los datos personales o vinculaciones de un apoderado
   */
  async update(id: string, dto: DatosActualizacionApoderado): Promise<ApoderadoEntity> {
    const apoderadoActual = await this.findOne(id);

    if (
      dto.dni &&
      dto.dni !== apoderadoActual.persona.dni &&
      (await this.repositorio.dniEnUso(dto.dni))
    ) {
      throw new ConflictException(`Ya existe una persona registrada con el DNI '${dto.dni}'`);
    }

    if (dto.estudianteId && !(await this.repositorio.estudianteVigenteExiste(dto.estudianteId))) {
      throw new NotFoundException(`El estudiante con ID '${dto.estudianteId}' no existe`);
    }

    await this.repositorio.guardarCambios(
      id,
      apoderadoActual.persona.id,
      cambiosDePersona(dto),
      dto.estudianteId === undefined
        ? undefined
        : {
            estudianteId: dto.estudianteId,
            parentesco: dto.parentesco,
            esPrincipal: dto.esPrincipal,
          },
    );

    return this.findOne(id);
  }
}
