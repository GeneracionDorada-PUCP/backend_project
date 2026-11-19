import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { PersonaEntity } from '../dominio/persona.entity.js';
import { TipoPersona, type FiltroPersona } from '../dominio/persona.types.js';
import { RepositorioDirectorioPersonas } from '../dominio/puertos/repositorio-directorio-personas.js';

interface RegistroPersonaConsulta {
  id: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  dni: string;
  correo: string | null;
  telefono: string | null;
  docente: {
    id: string;
    codigo_docente: string;
    activo: boolean;
  } | null;
  estudiante: {
    id: string;
    codigo_estudiante: string;
    fecha_eliminacion: Date | null;
  }[];
  apoderado: {
    id: string;
  }[];
  cuenta_usuario?: {
    id: string;
  } | null;
}

/** Lo que se lee de cada persona del directorio: sus datos básicos y una marca de cada perfil. */
const SELECCION_PERSONA = {
  id: true,
  nombres: true,
  apellido_paterno: true,
  apellido_materno: true,
  dni: true,
  correo: true,
  telefono: true,
  docente: {
    select: {
      id: true,
      codigo_docente: true,
      activo: true,
    },
  },
  estudiante: {
    select: {
      id: true,
      codigo_estudiante: true,
      fecha_eliminacion: true,
    },
    orderBy: { fecha_creacion: 'asc' },
    take: 1,
  },
  apoderado: {
    select: {
      id: true,
    },
    orderBy: { fecha_creacion: 'asc' },
    take: 1,
  },
  cuenta_usuario: {
    select: {
      id: true,
    },
  },
} as const satisfies Prisma.personaSelect;

/**
 * Construye el filtro de búsqueda parcial insensible a mayúsculas/minúsculas.
 * @param termino Texto a buscar en nombres, apellidos, DNI o códigos de rol
 * @returns Condición de búsqueda para Prisma o null si no se envió término
 */
function construirFiltroBusqueda(termino?: string): Prisma.personaWhereInput | null {
  if (!termino || termino.trim().length === 0) {
    return null;
  }
  const texto = termino.trim();
  return {
    OR: [
      { nombres: { contains: texto, mode: 'insensitive' } },
      { apellido_paterno: { contains: texto, mode: 'insensitive' } },
      { apellido_materno: { contains: texto, mode: 'insensitive' } },
      { dni: { contains: texto, mode: 'insensitive' } },
      {
        docente: {
          is: {
            codigo_docente: { contains: texto, mode: 'insensitive' },
          },
        },
      },
      {
        estudiante: {
          some: {
            codigo_estudiante: { contains: texto, mode: 'insensitive' },
          },
        },
      },
    ],
  };
}

/** Condición de estado de un estudiante a partir de su borrado lógico. */
function construirFiltroEstudianteActivo(activo: boolean): Prisma.estudianteWhereInput {
  return {
    fecha_eliminacion: activo ? null : { not: null },
  };
}

/**
 * Construye las condiciones de filtrado por rol y estado según las reglas de negocio.
 * @returns Condición de Prisma o null si no se especificaron filtros
 */
function construirFiltroTipoYEstado(
  tipo?: TipoPersona,
  activo?: boolean,
): Prisma.personaWhereInput | null {
  if (!tipo && activo === undefined) {
    return null;
  }

  if (tipo === TipoPersona.DOCENTE) {
    return {
      docente: {
        is: activo !== undefined ? { activo } : {},
      },
    };
  }

  if (tipo === TipoPersona.ESTUDIANTE) {
    return {
      estudiante: {
        some: activo !== undefined ? construirFiltroEstudianteActivo(activo) : {},
      },
    };
  }

  if (tipo === TipoPersona.APODERADO) {
    return {
      apoderado: {
        some: {},
      },
    };
  }

  if (activo !== undefined) {
    return {
      OR: [
        { docente: { is: { activo } } },
        {
          estudiante: {
            some: construirFiltroEstudianteActivo(activo),
          },
        },
      ],
    };
  }

  return null;
}

/** Transforma el registro leído a la entidad de salida con los roles de perfil agregados. */
function mapearEntidad(registro: RegistroPersonaConsulta): PersonaEntity {
  const estudiante = registro.estudiante[0] ?? null;
  const apoderado = registro.apoderado[0] ?? null;

  const roles: string[] = [];
  if (registro.docente !== null) {
    roles.push('docente');
  }
  if (estudiante !== null) {
    roles.push('estudiante');
  }
  if (apoderado !== null) {
    roles.push('apoderado');
  }

  return {
    id: registro.id,
    nombres: registro.nombres,
    apellido_paterno: registro.apellido_paterno,
    apellido_materno: registro.apellido_materno,
    dni: registro.dni,
    correo: registro.correo,
    telefono: registro.telefono,
    roles,
    docente: registro.docente,
    estudiante,
    apoderado,
    tiene_cuenta: Boolean(registro.cuenta_usuario),
  };
}

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Consulta, búsqueda y filtrado de personas en la base de datos.
 */
@Injectable()
export class RepositorioDirectorioPersonasPrisma extends RepositorioDirectorioPersonas {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listar(filtro: FiltroPersona): Promise<PersonaEntity[]> {
    const condiciones: Prisma.personaWhereInput[] = [{ fecha_eliminacion: null }];

    const filtroBusqueda = construirFiltroBusqueda(filtro.buscar);
    if (filtroBusqueda !== null) {
      condiciones.push(filtroBusqueda);
    }

    const filtroTipoEstado = construirFiltroTipoYEstado(filtro.tipo, filtro.activo);
    if (filtroTipoEstado !== null) {
      condiciones.push(filtroTipoEstado);
    }

    const registros = await this.prisma.persona.findMany({
      where: { AND: condiciones },
      select: SELECCION_PERSONA,
      orderBy: [{ apellido_paterno: 'asc' }, { apellido_materno: 'asc' }, { nombres: 'asc' }],
    });

    return registros.map((registro) => mapearEntidad(registro));
  }

  async buscarPorDni(dni: string): Promise<PersonaEntity | null> {
    const registro = await this.prisma.persona.findFirst({
      where: { dni: dni.trim(), fecha_eliminacion: null },
      select: SELECCION_PERSONA,
    });
    return registro ? mapearEntidad(registro) : null;
  }
}
