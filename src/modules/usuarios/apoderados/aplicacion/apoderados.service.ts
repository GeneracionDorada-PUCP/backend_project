import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  DatosActualizacionApoderado,
  DatosRegistroApoderado,
  FiltroApoderado,
} from '../dominio/apoderado.types.js';
import { ApoderadoEntity } from '../dominio/apoderado.entity.js';

/**
 * @description Inclusión estándar para consultas de apoderado con persona y estudiantes vinculados
 */
const APODERADO_INCLUDE_RELACIONES = {
  // De la cuenta solo el estado: la fila completa trae datos sensibles como el hash de la contraseña
  persona: { include: { cuenta_usuario: { select: { estado: true } } } },
  estudiante_apoderado: {
    include: {
      estudiante: {
        include: {
          persona: true,
        },
      },
    },
  },
} as const satisfies Prisma.apoderadoInclude;

/**
 * @description Servicio encargado de la gestión integral de apoderados, persona y vinculación con estudiantes
 */
@Injectable()
export class ApoderadosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra un nuevo apoderado junto a sus datos personales y opcionalmente lo vincula a un estudiante
   */
  async create(dto: DatosRegistroApoderado): Promise<ApoderadoEntity> {
    // 1. Validar si la persona ya existe en el sistema
    const personaExistente = await this.prisma.persona.findFirst({
      where: { dni: dto.dni },
      include: {
        apoderado: { where: { fecha_eliminacion: null } },
        cuenta_usuario: { include: { cuenta_rol: true } },
      },
    });

    if (personaExistente && personaExistente.apoderado.length > 0) {
      throw new ConflictException(`Ya existe un apoderado registrado con el DNI '${dto.dni}'`);
    }

    // 2. Si se especificó un estudiante, validar que exista y no esté eliminado
    if (dto.estudianteId) {
      const estudianteExistente = await this.prisma.estudiante.findUnique({
        where: { id: dto.estudianteId },
      });
      if (!estudianteExistente || estudianteExistente.fecha_eliminacion !== null) {
        throw new NotFoundException(`El estudiante con ID '${dto.estudianteId}' no existe`);
      }
    }

    // 3. Validar que el correo no pertenezca a otra persona o cuenta distinta
    if (dto.correo) {
      const correoNormalizado = dto.correo.trim().toLowerCase();
      const cuentaConCorreo = await this.prisma.cuenta_usuario.findFirst({
        where: {
          correo_acceso: correoNormalizado,
          ...(personaExistente ? { persona_id: { not: personaExistente.id } } : {}),
        },
      });
      if (cuentaConCorreo) {
        throw new ConflictException(
          `El correo '${correoNormalizado}' ya pertenece a otra cuenta de usuario`,
        );
      }
      const personaConCorreo = await this.prisma.persona.findFirst({
        where: {
          correo: correoNormalizado,
          ...(personaExistente ? { id: { not: personaExistente.id } } : {}),
        },
      });
      if (personaConCorreo) {
        throw new ConflictException(
          `El correo '${correoNormalizado}' ya se encuentra registrado para otra persona`,
        );
      }
    }

    // 4. Ejecutar creación atómica en transacción
    const apoderadoCreado = await this.prisma.$transaction(async (tx) => {
      let personaId: string;

      if (personaExistente) {
        personaId = personaExistente.id;
        const personaUpdateData: Prisma.personaUpdateInput = {};
        if (dto.direccion) {
          personaUpdateData.direccion = dto.direccion.trim();
        }
        if (dto.telefono) {
          personaUpdateData.telefono = dto.telefono.trim();
        }
        if (dto.correo) {
          personaUpdateData.correo = dto.correo.trim().toLowerCase();
        }

        if (Object.keys(personaUpdateData).length > 0) {
          await tx.persona.update({
            where: { id: personaExistente.id },
            data: personaUpdateData,
          });
        }
      } else {
        const persona = await tx.persona.create({
          data: {
            nombres: dto.nombres.trim(),
            apellido_paterno: dto.apellidoPaterno.trim(),
            apellido_materno: dto.apellidoMaterno?.trim() ?? null,
            dni: dto.dni.trim(),
            fecha_nacimiento: dto.fechaNacimiento ?? new Date(),
            genero: dto.genero?.trim() ?? null,
            direccion: dto.direccion?.trim() ?? null,
            telefono: dto.telefono?.trim() ?? null,
            correo: dto.correo?.trim().toLowerCase() ?? null,
          },
        });
        personaId = persona.id;
      }

      const nuevoApoderado = await tx.apoderado.create({
        data: { persona_id: personaId },
      });

      if (dto.estudianteId) {
        await tx.estudiante_apoderado.create({
          data: {
            estudiante_id: dto.estudianteId,
            apoderado_id: nuevoApoderado.id,
            parentesco: dto.parentesco ?? 'TUTOR_LEGAL',
            es_principal: dto.esPrincipal ?? true,
          },
        });
      }

      // Si la persona ya tenía cuenta de usuario, vincular el rol de apoderado
      if (personaExistente?.cuenta_usuario) {
        const rolApoderado = await tx.rol.findFirst({
          where: { nombre: { equals: Rol.APODERADO, mode: 'insensitive' } },
        });
        if (rolApoderado) {
          await tx.cuenta_rol.upsert({
            where: {
              cuenta_usuario_id_rol_id: {
                cuenta_usuario_id: personaExistente.cuenta_usuario.id,
                rol_id: rolApoderado.id,
              },
            },
            create: {
              cuenta_usuario_id: personaExistente.cuenta_usuario.id,
              rol_id: rolApoderado.id,
            },
            update: {},
          });
        }
      }

      return nuevoApoderado;
    });

    return this.findOne(apoderadoCreado.id);
  }

  /**
   * Obtiene la lista de apoderados registrados (excluyendo eliminados lógicamente)
   */
  async findAll(filtro?: FiltroApoderado): Promise<ApoderadoEntity[]> {
    const where: Prisma.apoderadoWhereInput = {
      fecha_eliminacion:
        filtro?.activo !== undefined ? (filtro.activo ? null : { not: null }) : null,
    };

    if (filtro?.buscar && filtro.buscar.trim().length > 0) {
      const texto = filtro.buscar.trim();
      where.persona = {
        OR: [
          { nombres: { contains: texto, mode: 'insensitive' } },
          { apellido_paterno: { contains: texto, mode: 'insensitive' } },
          { apellido_materno: { contains: texto, mode: 'insensitive' } },
          { dni: { contains: texto, mode: 'insensitive' } },
        ],
      };
    }

    const apoderados = await this.prisma.apoderado.findMany({
      where,
      include: APODERADO_INCLUDE_RELACIONES,
      orderBy: [
        { persona: { apellido_paterno: 'asc' } },
        { persona: { apellido_materno: 'asc' } },
        { persona: { nombres: 'asc' } },
      ],
    });

    return apoderados.map((apoderado) => ApoderadoEntity.fromPrisma(apoderado));
  }

  /**
   * Busca un apoderado por su ID
   */
  async findOne(id: string): Promise<ApoderadoEntity> {
    const apoderado = await this.prisma.apoderado.findUnique({
      where: { id },
      include: APODERADO_INCLUDE_RELACIONES,
    });

    if (!apoderado || apoderado.fecha_eliminacion !== null) {
      throw new NotFoundException(`Apoderado con ID '${id}' no encontrado`);
    }

    return ApoderadoEntity.fromPrisma(apoderado);
  }

  /**
   * Actualiza los datos personales o vinculaciones de un apoderado
   */
  async update(id: string, dto: DatosActualizacionApoderado): Promise<ApoderadoEntity> {
    const apoderadoActual = await this.findOne(id);

    // Validar DNI si cambia
    if (dto.dni && dto.dni !== apoderadoActual.persona.dni) {
      const personaDuplicada = await this.prisma.persona.findFirst({
        where: { dni: dto.dni },
      });
      if (personaDuplicada) {
        throw new ConflictException(`Ya existe una persona registrada con el DNI '${dto.dni}'`);
      }
    }

    // Validar estudiante si se provee
    if (dto.estudianteId) {
      const estudianteExistente = await this.prisma.estudiante.findUnique({
        where: { id: dto.estudianteId },
      });
      if (!estudianteExistente || estudianteExistente.fecha_eliminacion !== null) {
        throw new NotFoundException(`El estudiante con ID '${dto.estudianteId}' no existe`);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const personaUpdateData: Prisma.personaUpdateInput = {};
      if (dto.nombres !== undefined) {
        personaUpdateData.nombres = dto.nombres.trim();
      }
      if (dto.apellidoPaterno !== undefined) {
        personaUpdateData.apellido_paterno = dto.apellidoPaterno.trim();
      }
      if (dto.apellidoMaterno !== undefined) {
        personaUpdateData.apellido_materno = dto.apellidoMaterno?.trim() ?? null;
      }
      if (dto.dni !== undefined) {
        personaUpdateData.dni = dto.dni.trim();
      }
      if (dto.fechaNacimiento !== undefined) {
        personaUpdateData.fecha_nacimiento = dto.fechaNacimiento;
      }
      if (dto.genero !== undefined) {
        personaUpdateData.genero = dto.genero.trim();
      }
      if (dto.direccion !== undefined) {
        personaUpdateData.direccion = dto.direccion?.trim() ?? null;
      }
      if (dto.telefono !== undefined) {
        personaUpdateData.telefono = dto.telefono?.trim() ?? null;
      }
      if (dto.correo !== undefined) {
        const correoNormalizado = dto.correo?.trim().toLowerCase() ?? null;
        personaUpdateData.correo = correoNormalizado;

        if (correoNormalizado) {
          const personaConCorreo = await tx.persona.findFirst({
            where: {
              correo: correoNormalizado,
              id: { not: apoderadoActual.persona.id },
            },
          });
          if (personaConCorreo) {
            throw new ConflictException(
              `El correo '${correoNormalizado}' ya se encuentra registrado para otra persona`,
            );
          }

          const cuenta = await tx.cuenta_usuario.findUnique({
            where: { persona_id: apoderadoActual.persona.id },
          });

          const cuentaExistente = await tx.cuenta_usuario.findFirst({
            where: {
              correo_acceso: correoNormalizado,
              ...(cuenta ? { id: { not: cuenta.id } } : {}),
            },
          });
          if (cuentaExistente) {
            throw new ConflictException(
              `El correo '${correoNormalizado}' ya pertenece a otra cuenta de usuario`,
            );
          }

          if (cuenta && cuenta.correo_acceso !== correoNormalizado) {
            await tx.cuenta_usuario.update({
              where: { id: cuenta.id },
              data: {
                correo_acceso: correoNormalizado,
                fecha_modificacion: new Date(),
              },
            });
          }
        }
      }

      if (Object.keys(personaUpdateData).length > 0) {
        await tx.persona.update({
          where: { id: apoderadoActual.persona.id },
          data: personaUpdateData,
        });
      }

      if (dto.estudianteId !== undefined) {
        await tx.estudiante_apoderado.upsert({
          where: {
            estudiante_id_apoderado_id: {
              estudiante_id: dto.estudianteId,
              apoderado_id: id,
            },
          },
          create: {
            estudiante_id: dto.estudianteId,
            apoderado_id: id,
            parentesco: dto.parentesco ?? 'TUTOR_LEGAL',
            es_principal: dto.esPrincipal ?? true,
          },
          update: {
            parentesco: dto.parentesco,
            es_principal: dto.esPrincipal,
          },
        });
      }
    });

    return this.findOne(id);
  }

  /**
   * Desactiva lógicamente un apoderado
   */
  async remove(id: string): Promise<{ message: string }> {
    await this.findOne(id);

    await this.prisma.apoderado.update({
      where: { id },
      data: { fecha_eliminacion: new Date() },
    });

    return {
      message: 'Apoderado eliminado correctamente',
    };
  }
}
