import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CodigoErrorEspacio } from '../../dominio/errores/codigo-error-espacio.js';
import { RepositorioEspacios } from '../../dominio/puertos/repositorio-espacios.js';
import { claveDeNombre } from '../../dominio/reglas/datos-espacio.js';
import type {
  DatosEspacio,
  Espacio,
  FiltroEspacios,
  SeccionExcedida,
  UsoEspacio,
} from '../../dominio/tipos/espacio.types.js';
import { EspaciosService } from '../espacios.service.js';

const FECHA = new Date('2026-11-17T12:00:00.000Z');

function espacio(sobrescribir: Partial<Espacio> = {}): Espacio {
  return {
    id: 'e1',
    nombre: 'Sala de música',
    tipo: 'SALA_DE_MUSICA',
    descripcion: null,
    capacidad: 25,
    activo: true,
    fechaCreacion: FECHA,
    fechaModificacion: FECHA,
    ...sobrescribir,
  };
}

/** Repositorio en memoria: guarda los espacios y devuelve el uso y las secciones que se le indiquen. */
class RepositorioFalso extends RepositorioEspacios {
  espacios: Espacio[];
  uso: UsoEspacio = { secciones: [], clases: 0 };
  excedidas: SeccionExcedida[] = [];
  consultasDeUso = 0;
  consultasDeCapacidad = 0;
  escrituras = 0;

  constructor(espacios: Espacio[] = []) {
    super();
    this.espacios = espacios;
  }

  listar = vi.fn((filtro: FiltroEspacios) => {
    void filtro;
    return Promise.resolve(this.espacios);
  });

  obtener(id: string): Promise<Espacio | null> {
    return Promise.resolve(this.espacios.find((e) => e.id === id) ?? null);
  }

  existeNombre(clave: string, excluirId?: string): Promise<boolean> {
    return Promise.resolve(
      this.espacios.some((e) => e.id !== excluirId && claveDeNombre(e.nombre) === clave),
    );
  }

  crear(datos: DatosEspacio): Promise<Espacio> {
    this.escrituras += 1;
    const nuevo = espacio({ ...datos, id: `n${this.espacios.length + 1}` });
    this.espacios.push(nuevo);
    return Promise.resolve(nuevo);
  }

  actualizar(id: string, datos: DatosEspacio): Promise<Espacio> {
    this.escrituras += 1;
    const actual = this.espacios.find((e) => e.id === id)!;
    Object.assign(actual, datos);
    return Promise.resolve(actual);
  }

  cambiarActivo(id: string, activo: boolean): Promise<Espacio> {
    this.escrituras += 1;
    const actual = this.espacios.find((e) => e.id === id)!;
    actual.activo = activo;
    return Promise.resolve(actual);
  }

  usoEnAniosVigentes(): Promise<UsoEspacio> {
    this.consultasDeUso += 1;
    return Promise.resolve(this.uso);
  }

  seccionesQueExcedenCapacidad(): Promise<SeccionExcedida[]> {
    this.consultasDeCapacidad += 1;
    return Promise.resolve(this.excedidas);
  }
}

function crear(espacios: Espacio[] = [espacio()]) {
  const repositorio = new RepositorioFalso(espacios);
  return { repositorio, servicio: new EspaciosService(repositorio) };
}

async function falla(promesa: Promise<unknown>): Promise<unknown> {
  try {
    await promesa;
  } catch (error) {
    return error;
  }
  throw new Error('Debía fallar');
}

function cuerpo(error: unknown): { codigo: string; detalle?: unknown } {
  return (error as BadRequestException).getResponse() as { codigo: string; detalle?: unknown };
}

describe('EspaciosService', () => {
  describe('consultas', () => {
    it('listar entrega el filtro al repositorio', async () => {
      const { repositorio, servicio } = crear();

      await servicio.listar({ activo: true, tipo: 'AULA' });

      expect(repositorio.listar).toHaveBeenCalledWith({ activo: true, tipo: 'AULA' });
    });

    it('obtener responde 404 con el código si no existe', async () => {
      const { servicio } = crear([]);

      const error = await falla(servicio.obtener('x'));

      expect(error).toBeInstanceOf(NotFoundException);
      expect(cuerpo(error).codigo).toBe(CodigoErrorEspacio.ESPACIO_NO_ENCONTRADO);
    });
  });

  describe('crear', () => {
    it('normaliza los datos y guarda el espacio', async () => {
      const { repositorio, servicio } = crear([]);

      const creado = await servicio.crear({
        nombre: '  Auditorio ',
        tipo: 'AUDITORIO',
        descripcion: '  ',
        capacidad: 150,
      });

      expect(creado).toMatchObject({ nombre: 'Auditorio', descripcion: null, capacidad: 150 });
      expect(repositorio.escrituras).toBe(1);
    });

    it('rechaza un nombre repetido sin importar mayúsculas ni tildes', async () => {
      const { servicio } = crear([espacio({ nombre: 'Sala de música' })]);

      const error = await falla(
        servicio.crear({ nombre: 'SALA  DE MUSICA', tipo: 'AULA', capacidad: 10 }),
      );

      expect(error).toBeInstanceOf(ConflictException);
      expect(cuerpo(error).codigo).toBe(CodigoErrorEspacio.ESPACIO_NOMBRE_DUPLICADO);
    });

    it('datos inválidos responden 400 y no guardan nada', async () => {
      const { repositorio, servicio } = crear([]);

      const error = await falla(servicio.crear({ nombre: 'A', tipo: 'AULA', capacidad: 10 }));

      expect(error).toBeInstanceOf(BadRequestException);
      expect(repositorio.escrituras).toBe(0);
    });
  });

  describe('modificar', () => {
    it('mezcla los cambios con lo que ya tiene el espacio', async () => {
      const { repositorio, servicio } = crear([espacio({ descripcion: 'Por turnos' })]);

      const modificado = await servicio.modificar('e1', { capacidad: 30 });

      expect(modificado).toMatchObject({
        nombre: 'Sala de música',
        descripcion: 'Por turnos',
        capacidad: 30,
      });
      expect(repositorio.escrituras).toBe(1);
    });

    it('sin cambios no escribe nada', async () => {
      const { repositorio, servicio } = crear();

      const resultado = await servicio.modificar('e1', {});

      expect(resultado.id).toBe('e1');
      expect(repositorio.escrituras).toBe(0);
    });

    it('cambiar solo las mayúsculas del propio nombre no choca consigo mismo', async () => {
      const { servicio } = crear();

      const modificado = await servicio.modificar('e1', { nombre: 'SALA DE MÚSICA' });

      expect(modificado.nombre).toBe('SALA DE MÚSICA');
    });

    it('rechaza el nombre de otro espacio', async () => {
      const { servicio } = crear([
        espacio(),
        espacio({ id: 'e2', nombre: 'Auditorio', tipo: 'AUDITORIO' }),
      ]);

      const error = await falla(servicio.modificar('e1', { nombre: 'auditorio' }));

      expect(cuerpo(error).codigo).toBe(CodigoErrorEspacio.ESPACIO_NOMBRE_DUPLICADO);
    });

    it('bajar la capacidad por debajo del aforo de una sección con aula base se rechaza', async () => {
      const { repositorio, servicio } = crear();
      repositorio.excedidas = [{ nombre: 'A', gradoNombre: '1.°', anio: 2026, aforo: 30 }];

      const error = await falla(servicio.modificar('e1', { capacidad: 20 }));

      expect(error).toBeInstanceOf(ConflictException);
      expect(cuerpo(error).codigo).toBe(CodigoErrorEspacio.ESPACIO_CAPACIDAD_INSUFICIENTE);
      expect(repositorio.escrituras).toBe(0);
    });

    it('un espacio sin secciones ni clases asociadas nunca se bloquea al bajar la capacidad', async () => {
      const { servicio } = crear();

      const modificado = await servicio.modificar('e1', { capacidad: 1 });

      expect(modificado.capacidad).toBe(1);
    });

    it('subir la capacidad no consulta las secciones', async () => {
      const { repositorio, servicio } = crear();

      await servicio.modificar('e1', { capacidad: 40 });

      expect(repositorio.consultasDeCapacidad).toBe(0);
    });

    it('un espacio inexistente responde 404', async () => {
      const { servicio } = crear([]);

      const error = await falla(servicio.modificar('x', { capacidad: 5 }));

      expect(error).toBeInstanceOf(NotFoundException);
    });
  });

  describe('desactivar y reactivar', () => {
    it('desactiva un espacio sin uso', async () => {
      const { servicio } = crear();

      expect((await servicio.desactivar('e1')).activo).toBe(false);
    });

    it('un espacio en uso no se desactiva y el error dice dónde se usa', async () => {
      const { repositorio, servicio } = crear();
      repositorio.uso = {
        secciones: [{ id: 's1', nombre: 'A', gradoNombre: '1.°', anio: 2026 }],
        clases: 12,
      };

      const error = await falla(servicio.desactivar('e1'));

      expect(error).toBeInstanceOf(ConflictException);
      expect(cuerpo(error)).toMatchObject({
        codigo: CodigoErrorEspacio.ESPACIO_EN_USO,
        detalle: repositorio.uso,
      });
      expect(repositorio.escrituras).toBe(0);
    });

    it('desactivar uno ya inactivo no consulta ni cambia nada', async () => {
      const { repositorio, servicio } = crear([espacio({ activo: false })]);

      const resultado = await servicio.desactivar('e1');

      expect(resultado.activo).toBe(false);
      expect(repositorio.consultasDeUso).toBe(0);
      expect(repositorio.escrituras).toBe(0);
    });

    it('reactiva un espacio inactivo y reactivar uno activo no cambia nada', async () => {
      const { repositorio, servicio } = crear([espacio({ activo: false })]);

      expect((await servicio.reactivar('e1')).activo).toBe(true);
      expect(repositorio.escrituras).toBe(1);

      await servicio.reactivar('e1');
      expect(repositorio.escrituras).toBe(1);
    });
  });
});
