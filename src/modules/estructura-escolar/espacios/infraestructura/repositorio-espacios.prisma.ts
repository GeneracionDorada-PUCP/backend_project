import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ErrorEspacio } from '../dominio/errores/error-espacio.js';
import { RepositorioEspacios } from '../dominio/puertos/repositorio-espacios.js';
import { claveDeNombre } from '../dominio/reglas/datos-espacio.js';
import type {
  DatosEspacio,
  Espacio,
  FiltroEspacios,
  SeccionExcedida,
  UsoEspacio,
} from '../dominio/tipos/espacio.types.js';

/** Años que todavía admiten cambios: todos menos los cerrados. */
const ANIO_NO_CERRADO = { activo: { not: 'CERRADO' } } satisfies Prisma.anio_escolarWhereInput;

const SELECT_SECCION = {
  nombre: true,
  aforo: true,
  grado: { select: { nombre: true } },
  anio_escolar: { select: { anio: true } },
} satisfies Prisma.seccion_grado_anioSelect;

function aEspacio(registro: Prisma.espacioGetPayload<object>): Espacio {
  return {
    id: registro.id,
    nombre: registro.nombre,
    tipo: registro.tipo,
    descripcion: registro.descripcion,
    capacidad: registro.capacidad,
    activo: registro.activo,
    fechaCreacion: registro.fecha_creacion,
    fechaModificacion: registro.fecha_modificacion,
  };
}

function codigoPrisma(error: unknown): string | undefined {
  return error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined;
}

/**
 * @description Lee y guarda los espacios en la tabla `espacio` y consulta dónde se usan (aula base de las
 * secciones y clases de los horarios).
 */
@Injectable()
export class RepositorioEspaciosPrisma extends RepositorioEspacios {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listar(filtro: FiltroEspacios): Promise<Espacio[]> {
    const where: Prisma.espacioWhereInput = {};
    if (filtro.activo !== undefined) {
      where.activo = filtro.activo;
    }
    if (filtro.tipo !== undefined) {
      where.tipo = filtro.tipo;
    }
    const registros = await this.prisma.espacio.findMany({ where, orderBy: { nombre: 'asc' } });
    return registros.map(aEspacio);
  }

  async obtener(id: string): Promise<Espacio | null> {
    const registro = await this.prisma.espacio.findUnique({ where: { id } });
    return registro ? aEspacio(registro) : null;
  }

  // shortcut: compara en memoria los nombres de todos los espacios; son pocas decenas, y si llegaran a
  // miles convendría una columna con la clave normalizada y un índice único.
  async existeNombre(clave: string, excluirId?: string): Promise<boolean> {
    const nombres = await this.prisma.espacio.findMany({ select: { id: true, nombre: true } });
    return nombres.some((e) => e.id !== excluirId && claveDeNombre(e.nombre) === clave);
  }

  async crear(datos: DatosEspacio): Promise<Espacio> {
    try {
      return aEspacio(await this.prisma.espacio.create({ data: datos }));
    } catch (error) {
      throw this.traducir(error, datos.nombre);
    }
  }

  async actualizar(id: string, datos: DatosEspacio): Promise<Espacio> {
    try {
      const registro = await this.prisma.espacio.update({
        where: { id },
        data: { ...datos, fecha_modificacion: new Date() },
      });
      return aEspacio(registro);
    } catch (error) {
      throw this.traducir(error, datos.nombre);
    }
  }

  async cambiarActivo(id: string, activo: boolean): Promise<Espacio> {
    try {
      const registro = await this.prisma.espacio.update({
        where: { id },
        data: { activo, fecha_modificacion: new Date() },
      });
      return aEspacio(registro);
    } catch (error) {
      throw this.traducir(error);
    }
  }

  async usoEnAniosVigentes(id: string): Promise<UsoEspacio> {
    const [secciones, clases] = await Promise.all([
      this.prisma.seccion_grado_anio.findMany({
        where: { espacio_id: id, anio_escolar: ANIO_NO_CERRADO },
        select: { id: true, ...SELECT_SECCION },
        orderBy: [{ anio_escolar: { anio: 'asc' } }, { nombre: 'asc' }],
      }),
      this.prisma.bloque_horario.count({
        where: {
          espacio_id: id,
          franja_horaria: { configuracion_horario: { anio_escolar: ANIO_NO_CERRADO } },
        },
      }),
    ]);
    return {
      secciones: secciones.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        gradoNombre: s.grado.nombre,
        anio: s.anio_escolar.anio,
      })),
      clases,
    };
  }

  async seccionesQueExcedenCapacidad(id: string, capacidad: number): Promise<SeccionExcedida[]> {
    const secciones = await this.prisma.seccion_grado_anio.findMany({
      where: {
        aforo: { gt: capacidad },
        anio_escolar: ANIO_NO_CERRADO,
        // Cuenta la sección que lo tiene de aula base y la que lo usa como espacio propio en alguna clase.
        OR: [
          { espacio_id: id },
          {
            horario: {
              asignacion_curso: { some: { bloque_horario: { some: { espacio_id: id } } } },
            },
          },
        ],
      },
      select: SELECT_SECCION,
      orderBy: [{ anio_escolar: { anio: 'asc' } }, { nombre: 'asc' }],
    });
    return secciones.map((s) => ({
      nombre: s.nombre,
      gradoNombre: s.grado.nombre,
      anio: s.anio_escolar.anio,
      aforo: s.aforo,
    }));
  }

  /** `P2002` es una violación de unicidad (el nombre) y `P2025`, que el espacio no existe. */
  private traducir(error: unknown, nombre?: string): unknown {
    const codigo = codigoPrisma(error);
    if (codigo === 'P2002') {
      return ErrorEspacio.nombreDuplicado(nombre ?? '');
    }
    if (codigo === 'P2025') {
      return ErrorEspacio.noEncontrado();
    }
    return error;
  }
}
