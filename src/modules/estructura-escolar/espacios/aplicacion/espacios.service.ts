import { Injectable } from '@nestjs/common';
import { ErrorEspacio } from '../dominio/errores/error-espacio.js';
import { RepositorioEspacios } from '../dominio/puertos/repositorio-espacios.js';
import {
  claveDeNombre,
  normalizarDatosEspacio,
  type EntradaEspacio,
} from '../dominio/reglas/datos-espacio.js';
import type { DatosEspacio, Espacio, FiltroEspacios } from '../dominio/tipos/espacio.types.js';
import { traducirErrorEspacio } from './traducir-error-espacio.js';

/**
 * @description Casos de uso de los espacios (aulas y salas): consultarlos, agregarlos, modificarlos y
 * desactivarlos o reactivarlos. Aplica las reglas de nombre único, de capacidad frente al aforo de las
 * secciones que lo usan como aula base y de no desactivar un espacio en uso.
 */
@Injectable()
export class EspaciosService {
  constructor(private readonly repositorio: RepositorioEspacios) {}

  /** Lista los espacios que cumplen el filtro, ordenados por nombre. */
  listar(filtro: FiltroEspacios): Promise<Espacio[]> {
    return this.repositorio.listar(filtro);
  }

  /** @throws NotFoundException con el código `ESPACIO_NO_ENCONTRADO` si no existe. */
  obtener(id: string): Promise<Espacio> {
    return this.ejecutar(() => this.exigir(id));
  }

  /**
   * Agrega un espacio.
   *
   * @throws BadRequestException si los datos no cumplen las reglas.
   * @throws ConflictException si ya hay un espacio con ese nombre (sin distinguir mayúsculas ni tildes).
   */
  crear(entrada: EntradaEspacio): Promise<Espacio> {
    return this.ejecutar(async () => {
      const datos = normalizarDatosEspacio(entrada);
      await this.exigirNombreLibre(datos.nombre);
      return this.repositorio.crear(datos);
    });
  }

  /**
   * Modifica los datos indicados; los demás se conservan. Sin cambios reales no escribe nada.
   *
   * @throws ConflictException si el nombre ya es de otro espacio o si la capacidad queda por debajo del
   * aforo de una sección que lo usa como aula base.
   */
  modificar(id: string, cambios: Partial<EntradaEspacio>): Promise<Espacio> {
    return this.ejecutar(async () => {
      const actual = await this.exigir(id);
      const datos = normalizarDatosEspacio({
        nombre: cambios.nombre ?? actual.nombre,
        tipo: cambios.tipo ?? actual.tipo,
        descripcion: cambios.descripcion === undefined ? actual.descripcion : cambios.descripcion,
        capacidad: cambios.capacidad ?? actual.capacidad,
      });
      if (this.esIgual(actual, datos)) {
        return actual;
      }
      await this.exigirNombreLibre(datos.nombre, id);
      if (datos.capacidad < actual.capacidad) {
        await this.exigirCapacidadSuficiente(id, datos.capacidad);
      }
      return this.repositorio.actualizar(id, datos);
    });
  }

  /**
   * Marca el espacio como inactivo. Si ya lo estaba no hace nada.
   *
   * @throws ConflictException con el código `ESPACIO_EN_USO` si lo usa una sección como aula base o una
   * clase en un año que no está cerrado.
   */
  desactivar(id: string): Promise<Espacio> {
    return this.ejecutar(async () => {
      const actual = await this.exigir(id);
      if (!actual.activo) {
        return actual;
      }
      const uso = await this.repositorio.usoEnAniosVigentes(id);
      if (uso.secciones.length > 0 || uso.clases > 0) {
        throw ErrorEspacio.enUso(uso);
      }
      return this.repositorio.cambiarActivo(id, false);
    });
  }

  /** Vuelve a activar el espacio. Si ya estaba activo no hace nada. */
  reactivar(id: string): Promise<Espacio> {
    return this.ejecutar(async () => {
      const actual = await this.exigir(id);
      return actual.activo ? actual : this.repositorio.cambiarActivo(id, true);
    });
  }

  private async exigir(id: string): Promise<Espacio> {
    const espacio = await this.repositorio.obtener(id);
    if (!espacio) {
      throw ErrorEspacio.noEncontrado();
    }
    return espacio;
  }

  private async exigirNombreLibre(nombre: string, excluirId?: string): Promise<void> {
    if (await this.repositorio.existeNombre(claveDeNombre(nombre), excluirId)) {
      throw ErrorEspacio.nombreDuplicado(nombre);
    }
  }

  private async exigirCapacidadSuficiente(id: string, capacidad: number): Promise<void> {
    const excedidas = await this.repositorio.seccionesQueExcedenCapacidad(id, capacidad);
    if (excedidas.length > 0) {
      throw ErrorEspacio.capacidadInsuficiente(excedidas);
    }
  }

  private esIgual(actual: Espacio, datos: DatosEspacio): boolean {
    return (
      actual.nombre === datos.nombre &&
      actual.tipo === datos.tipo &&
      actual.descripcion === datos.descripcion &&
      actual.capacidad === datos.capacidad
    );
  }

  /** Ejecuta un caso de uso y convierte los errores del dominio en excepciones HTTP. */
  private async ejecutar<T>(accion: () => Promise<T>): Promise<T> {
    try {
      return await accion();
    } catch (error) {
      throw traducirErrorEspacio(error);
    }
  }
}
