import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PersonaEntity } from '../dominio/persona.entity.js';
import { FiltroPersona, TipoPersona } from '../dominio/persona.types.js';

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

  /**
   * Construye la condicion de estado de un estudiante a partir de su borrado logico
   * @param activo true para estudiantes vigentes, false para estudiantes eliminados
   * @returns Condicion de Prisma sobre fecha_eliminacion del estudiante
   */
  private construirFiltroEstudianteActivo(
    activo: boolean,
  ): Prisma.estudianteWhereInput {
    return {
      fecha_eliminacion: activo ? null : { not: null },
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
          is: activo !== undefined ? { activo } : {},
        },
      };
    }

    if (tipo === TipoPersona.ESTUDIANTE) {
      return {
        estudiante: {
          some:
            activo !== undefined
              ? this.construirFiltroEstudianteActivo(activo)
              : {},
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
              some: this.construirFiltroEstudianteActivo(activo),
            },
          },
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
   * Obtiene la lista de personas registradas aplicando criterios de busqueda y filtros
   * @param filtro Criterios de busqueda por texto, tipo de rol y estado activo
   * @returns Lista de personas con sus datos personales y los roles asociados
   */
  async listarPersonas(filtro: FiltroPersona): Promise<PersonaEntity[]> {
    const condiciones: Prisma.personaWhereInput[] = [
      { fecha_eliminacion: null },
    ];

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

    const where: Prisma.personaWhereInput = { AND: condiciones };

    const registros = await this.prisma.persona.findMany({
      where,
      select: {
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
      },
      orderBy: [
        { apellido_paterno: 'asc' },
        { apellido_materno: 'asc' },
        { nombres: 'asc' },
      ],
    });

    return registros.map((registro) => this.mapearEntidad(registro));
  }

  /**
   * Busca una persona por su DNI exacto
   * @param dni DNI de 8 dígitos de la persona
   */
  async buscarPorDni(dni: string): Promise<PersonaEntity | null> {
    const registro = await this.prisma.persona.findFirst({
      where: { dni: dni.trim(), fecha_eliminacion: null },
      select: {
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
      },
    });

    if (!registro) {
      return null;
    }
    return this.mapearEntidad(registro);
  }
}
