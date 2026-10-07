import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { FilterPersonaDto, TipoPersona } from './dto/filter-persona.dto.js';
import { PersonaEntity } from './entities/persona.entity.js';

interface RegistroPersonaConsulta {
  id: string;
  nombres: string;
  apellidos: string;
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
    estado: string;
  } | null;
  apoderado: {
    id: string;
  } | null;
}

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Servicio encargado de la logica de consulta, busqueda y filtrado de personas
 */
@Injectable()
export class PersonasService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Construye el filtro de busqueda parcial insensible a mayusculas/minusculas
   * @param termino Texto a buscar en nombres, apellidos, DNI o codigos de rol
   * @returns Condicion de busqueda para Prisma o null si no se envio termino
   */
  private construirFiltroBusqueda(
    termino?: string,
  ): Prisma.personaWhereInput | null {
    if (!termino || termino.trim().length === 0) {
      return null;
    }
    const texto = termino.trim();
    return {
      OR: [
        { nombres: { contains: texto, mode: 'insensitive' } },
        { apellidos: { contains: texto, mode: 'insensitive' } },
        { dni: { contains: texto, mode: 'insensitive' } },
        {
          docente: {
            codigo_docente: { contains: texto, mode: 'insensitive' },
          },
        },
        {
          estudiante: {
            codigo_estudiante: { contains: texto, mode: 'insensitive' },
          },
        },
      ],
    };
  }

  /**
   * Construye las condiciones de filtrado por rol y estado segun las reglas de negocio
   * @param tipo Rol de la persona (docente, estudiante, apoderado)
   * @param activo Estado activo o inactivo
   * @returns Condicion de Prisma o null si no se especificaron filtros
   */
  private construirFiltroTipoYEstado(
    tipo?: TipoPersona,
    activo?: boolean,
  ): Prisma.personaWhereInput | null {
    if (!tipo && activo === undefined) {
      return null;
    }

    if (tipo === TipoPersona.DOCENTE) {
      return {
        docente: {
          is: {
            ...(activo !== undefined ? { activo } : {}),
          },
        },
      };
    }

    if (tipo === TipoPersona.ESTUDIANTE) {
      return {
        estudiante: {
          is: {
            ...(activo !== undefined
              ? {
                estado: activo
                  ? { not: 'Retirado' }
                  : 'Retirado',
              }
              : {}),
          },
        },
      };
    }

    if (tipo === TipoPersona.APODERADO) {
      return {
        apoderado: {
          isNot: null,
        },
      };
    }

    if (activo !== undefined) {
      return {
        OR: [
          { docente: { activo } },
          { estudiante: { estado: activo ? { not: 'Retirado' } : 'Retirado' } },
        ],
      };
    }

    return null;
  }

  /**
   * Transforma el registro devuelto por Prisma a la entidad de salida con roles agregados
   * @param registro Registro crudo de persona con sus relaciones de roles
   * @returns Objeto de salida PersonaEntity
   */
  private mapearEntidad(registro: RegistroPersonaConsulta): PersonaEntity {
    const roles: string[] = [];
    if (registro.docente !== null) {
      roles.push('docente');
    }
    if (registro.estudiante !== null) {
      roles.push('estudiante');
    }
    if (registro.apoderado !== null) {
      roles.push('apoderado');
    }

    return {
      id: registro.id,
      nombres: registro.nombres,
      apellidos: registro.apellidos,
      dni: registro.dni,
      correo: registro.correo,
      telefono: registro.telefono,
      roles,
      docente: registro.docente,
      estudiante: registro.estudiante,
      apoderado: registro.apoderado,
    };
  }

  /**
   * Obtiene la lista de personas registradas aplicando criterios de busqueda y filtros
   * @param filtro Criterios de busqueda por texto, tipo de rol y estado activo
   * @returns Lista de personas con sus datos personales y los roles asociados
   */
  async listarPersonas(filtro: FilterPersonaDto): Promise<PersonaEntity[]> {
    const condiciones: Prisma.personaWhereInput[] = [];

    const filtroBusqueda = this.construirFiltroBusqueda(filtro.buscar);
    if (filtroBusqueda !== null) {
      condiciones.push(filtroBusqueda);
    }

    const filtroTipoEstado = this.construirFiltroTipoYEstado(
      filtro.tipo,
      filtro.activo,
    );
    if (filtroTipoEstado !== null) {
      condiciones.push(filtroTipoEstado);
    }

    const where: Prisma.personaWhereInput =
      condiciones.length > 0 ? { AND: condiciones } : {};

    const registros = await this.prisma.persona.findMany({
      where,
      select: {
        id: true,
        nombres: true,
        apellidos: true,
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
            estado: true,
          },
        },
        apoderado: {
          select: {
            id: true,
          },
        },
      },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
    });

    return registros.map((registro) => this.mapearEntidad(registro));
  }
}
