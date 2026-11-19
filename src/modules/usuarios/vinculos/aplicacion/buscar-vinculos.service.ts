import { Injectable } from '@nestjs/common';
import { RepositorioVinculos } from '../dominio/puertos/repositorio-vinculos.js';
import type { ApoderadoEncontrado, EstudianteEncontrado } from '../dominio/tipos/vinculos.types.js';

/** Largo mínimo del criterio para buscar; con menos no se consulta y la respuesta es vacía. */
export const LARGO_MINIMO_BUSQUEDA = 2;

/**
 * @description Búsqueda de apoderados y estudiantes vigentes para elegirlos al crear vínculos desde
 * «Registrar persona». No consulta con un criterio demasiado corto, para no listar a todos.
 */
@Injectable()
export class BuscarVinculosService {
  constructor(private readonly repositorio: RepositorioVinculos) {}

  async apoderados(criterio: string): Promise<ApoderadoEncontrado[]> {
    const limpio = criterio.trim();
    return limpio.length < LARGO_MINIMO_BUSQUEDA ? [] : this.repositorio.buscarApoderados(limpio);
  }

  async estudiantes(criterio: string): Promise<EstudianteEncontrado[]> {
    const limpio = criterio.trim();
    return limpio.length < LARGO_MINIMO_BUSQUEDA ? [] : this.repositorio.buscarEstudiantes(limpio);
  }
}
